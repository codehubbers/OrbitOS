// src/pages/api/news.js
// Allowlisted RSS proxy for the News Reader app. Accepts only known source IDs
// (never arbitrary URLs) to prevent SSRF, and caches responses in memory.

const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_ITEMS = 20;
const FETCH_TIMEOUT_MS = 8000;
const responseCache = new Map();

export const NEWS_SOURCES = {
  bbc: {
    id: 'bbc',
    name: 'BBC World',
    url: 'https://feeds.bbci.co.uk/news/world/rss.xml',
  },
  cnn: {
    id: 'cnn',
    name: 'CNN Top Stories',
    url: 'http://rss.cnn.com/rss/edition.rss',
  },
  npr: {
    id: 'npr',
    name: 'NPR News',
    url: 'https://feeds.npr.org/1001/rss.xml',
  },
  hn: {
    id: 'hn',
    name: 'Hacker News',
    url: 'https://news.ycombinator.com/rss',
  },
  techcrunch: {
    id: 'techcrunch',
    name: 'TechCrunch',
    url: 'https://techcrunch.com/feed/',
  },
};

function decodeEntities(text) {
  return String(text || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, code) => String.fromCharCode(Number(code)));
}

function stripTags(html) {
  return decodeEntities(html)
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTag(block, tag) {
  const match = new RegExp(
    `<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`,
    'i',
  ).exec(block);
  return match ? match[1].trim() : '';
}

function safeLink(raw) {
  const decoded = decodeEntities(raw).trim();
  try {
    const parsed = new URL(decoded);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
  } catch {
    /* invalid URL */
  }
  return '';
}

export function parseRssItems(xml, source) {
  const items = [];
  const regex = /<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = regex.exec(xml)) !== null && items.length < MAX_ITEMS) {
    const block = match[1];
    const title = stripTags(extractTag(block, 'title'));
    if (!title) continue;
    const link = safeLink(extractTag(block, 'link'));
    const rawDesc = extractTag(block, 'description');
    const summary = stripTags(rawDesc).slice(0, 400);
    const pubDate = extractTag(block, 'pubDate');
    const parsedDate = pubDate ? new Date(pubDate) : null;
    const publishedAt =
      parsedDate && !Number.isNaN(parsedDate.getTime())
        ? parsedDate.toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);

    items.push({
      id: `${source.id}_${items.length}_${link || title}`.slice(0, 120),
      sourceId: source.id,
      feed: source.name,
      title,
      summary: summary || 'Open the article link to read the full story.',
      url: link,
      publishedAt,
      read: false,
      bookmarked: false,
    });
  }
  return items;
}

async function fetchFeed(source) {
  const cached = responseCache.get(source.id);
  if (cached && cached.expiresAt > Date.now()) {
    return { articles: cached.articles, cacheStatus: 'HIT' };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(source.url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'OrbitOS-NewsReader/1.0',
        Accept: 'application/rss+xml, application/xml, text/xml',
      },
    });
    if (!response.ok) {
      throw new Error(`${source.name} returned ${response.status}`);
    }
    const xml = await response.text();
    const articles = parseRssItems(xml, source);
    responseCache.set(source.id, {
      articles,
      expiresAt: Date.now() + CACHE_TTL_MS,
    });
    return { articles, cacheStatus: 'MISS' };
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const sourceId =
    typeof req.query?.source === 'string'
      ? req.query.source.trim().toLowerCase()
      : 'bbc';

  if (sourceId === 'sources') {
    return res.status(200).json({
      sources: Object.values(NEWS_SOURCES).map(({ id, name }) => ({
        id,
        name,
      })),
    });
  }

  const source = NEWS_SOURCES[sourceId];
  if (!source) {
    return res.status(400).json({
      error: `Unknown news source. Choose one of: ${Object.keys(NEWS_SOURCES).join(', ')}`,
    });
  }

  try {
    const { articles, cacheStatus } = await fetchFeed(source);
    res.setHeader(
      'Cache-Control',
      'public, max-age=600, s-maxage=600, stale-while-revalidate=300',
    );
    res.setHeader('X-News-Cache', cacheStatus);
    return res.status(200).json({
      source: { id: source.id, name: source.name },
      articles,
    });
  } catch (error) {
    console.error('News API error:', error.message);
    return res.status(502).json({
      error: `Could not load ${source.name} right now. Please try again.`,
    });
  }
}

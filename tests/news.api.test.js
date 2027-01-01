import newsHandler, { NEWS_SOURCES, parseRssItems } from '@/pages/api/news';

function createRes() {
  const res = {
    statusCode: 200,
    body: undefined,
    headers: {},
    setHeader: jest.fn((name, value) => {
      res.headers[name.toLowerCase()] = value;
    }),
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body) => {
      res.body = body;
      return res;
    }),
  };
  return res;
}

const SAMPLE_RSS = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0"><channel><title>CNN</title>
  <item>
    <title><![CDATA[Orbit &amp; Beyond]]></title>
    <link>https://edition.cnn.com/orbit</link>
    <description><![CDATA[<p>Hello <b>world</b> story.</p>]]></description>
    <pubDate>Sat, 26 Dec 2026 04:00:00 GMT</pubDate>
  </item>
  <item>
    <title>Bad Link Story</title>
    <link>javascript:alert(1)</link>
    <description>Should drop unsafe link</description>
  </item>
</channel></rss>`;

describe('/api/news', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('parses RSS items safely, strips HTML, and rejects unsafe link schemes', () => {
    const items = parseRssItems(SAMPLE_RSS, NEWS_SOURCES.cnn);
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({
      feed: 'CNN Top Stories',
      title: 'Orbit & Beyond',
      summary: 'Hello world story.',
      url: 'https://edition.cnn.com/orbit',
      publishedAt: '2026-12-26',
    });
    expect(items[1].url).toBe('');
  });

  it('rejects non-GET methods with 405', async () => {
    const res = createRes();
    await newsHandler({ method: 'POST', query: {} }, res);
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET');
  });

  it('rejects unknown sources with 400 (SSRF protection)', async () => {
    const res = createRes();
    await newsHandler(
      { method: 'GET', query: { source: 'http://169.254.169.254' } },
      res,
    );
    expect(res.statusCode).toBe(400);
  });

  it('returns allowed source list for ?source=sources', async () => {
    const res = createRes();
    await newsHandler({ method: 'GET', query: { source: 'sources' } }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body.sources.map((s) => s.id)).toEqual(
      expect.arrayContaining(['bbc', 'cnn', 'npr', 'hn', 'techcrunch']),
    );
  });

  it('fetches and caches an allowlisted RSS feed', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce({
      ok: true,
      text: async () => SAMPLE_RSS,
    });
    const res1 = createRes();
    await newsHandler({ method: 'GET', query: { source: 'cnn' } }, res1);
    expect(res1.statusCode).toBe(200);
    expect(res1.headers['x-news-cache']).toBe('MISS');
    expect(res1.body.articles).toHaveLength(2);

    const res2 = createRes();
    await newsHandler({ method: 'GET', query: { source: 'cnn' } }, res2);
    expect(res2.statusCode).toBe(200);
    expect(res2.headers['x-news-cache']).toBe('HIT');
    expect(global.fetch).toHaveBeenCalledTimes(1);
  });
});

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export const READER_STORAGE_KEY = 'orbitos_news_reader';

const FEED_SOURCES = [
  { id: 'bbc', label: 'BBC' },
  { id: 'cnn', label: 'CNN' },
  { id: 'npr', label: 'NPR' },
  { id: 'hn', label: 'HN' },
  { id: 'techcrunch', label: 'TechCrunch' },
];

const STARTER_ARTICLES = [
  {
    id: 'art-1',
    feed: 'OrbitOS Blog',
    title: 'Welcome to OrbitOS News Reader',
    summary:
      'Pick a live news source above (BBC, CNN, NPR, Hacker News, or TechCrunch) to load current headlines, or save your own links.',
    url: 'https://github.com/codehubbers/OrbitOS',
    publishedAt: '2026-12-26',
    read: false,
    bookmarked: false,
  },
];

function isSafeWebUrl(value) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function loadSavedArticles() {
  try {
    const raw = window.localStorage.getItem(READER_STORAGE_KEY);
    if (!raw) return STARTER_ARTICLES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : STARTER_ARTICLES;
  } catch {
    return STARTER_ARTICLES;
  }
}

export default function ReaderApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [articles, setArticles] = useState(STARTER_ARTICLES);
  const [hydrated, setHydrated] = useState(false);
  const [activeSource, setActiveSource] = useState('bbc');
  const [view, setView] = useState('all'); // 'all' | 'unread' | 'bookmarked'
  const [query, setQuery] = useState('');
  const [selectedId, setSelectedId] = useState(STARTER_ARTICLES[0].id);
  const [loading, setLoading] = useState(false);
  const [feedError, setFeedError] = useState('');

  // Add item form
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState('');
  const [feed, setFeed] = useState('');
  const [url, setUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const loaded = loadSavedArticles();
    setArticles(loaded);
    if (loaded[0]) setSelectedId(loaded[0].id);
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      // Persist only bookmarked/custom articles so storage stays compact.
      const toKeep = articles.filter(
        (a) => !a.sourceId || a.bookmarked || a.read,
      );
      window.localStorage.setItem(READER_STORAGE_KEY, JSON.stringify(toKeep));
    } catch {
      /* ignore blocked storage */
    }
  }, [articles, hydrated]);

  const loadFeed = useCallback(async (sourceId) => {
    setActiveSource(sourceId);
    setLoading(true);
    setFeedError('');
    try {
      const res = await fetch(
        `/api/news?source=${encodeURIComponent(sourceId)}`,
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load feed.');
      }
      const incoming = Array.isArray(data?.articles) ? data.articles : [];
      setArticles((prev) => {
        const preserved = prev.filter((a) => !a.sourceId || a.bookmarked);
        const preservedIds = new Set(preserved.map((a) => a.id));
        const merged = [
          ...incoming.filter((a) => !preservedIds.has(a.id)),
          ...preserved,
        ];
        return merged;
      });
      if (incoming[0]) setSelectedId(incoming[0].id);
    } catch (err) {
      setFeedError(err?.message || 'Could not load live news right now.');
    } finally {
      setLoading(false);
    }
  }, []);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles
      .filter((a) => {
        if (view === 'unread') return !a.read;
        if (view === 'bookmarked') return a.bookmarked;
        return true;
      })
      .filter(
        (a) =>
          !q ||
          a.title.toLowerCase().includes(q) ||
          a.feed.toLowerCase().includes(q) ||
          a.summary.toLowerCase().includes(q),
      );
  }, [articles, view, query]);

  const selected = articles.find((a) => a.id === selectedId) || null;

  const toggleField = (id, field) => {
    setArticles((prev) =>
      prev.map((a) => (a.id === id ? { ...a, [field]: !a[field] } : a)),
    );
  };

  const handleDelete = (id) => {
    setArticles((prev) => prev.filter((a) => a.id !== id));
    if (selectedId === id) setSelectedId(null);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    setError('');
    const cleanTitle = title.trim();
    const cleanUrl = url.trim();
    if (!cleanTitle) {
      setError('Title is required.');
      return;
    }
    if (cleanUrl && !isSafeWebUrl(cleanUrl)) {
      setError('URL must start with https://');
      return;
    }
    const created = {
      id: `art_${Date.now()}`,
      feed: feed.trim() || 'Saved Link',
      title: cleanTitle,
      summary: summary.trim() || 'No summary provided.',
      url: cleanUrl,
      publishedAt: new Date().toISOString().slice(0, 10),
      read: false,
      bookmarked: true,
    };
    setArticles((prev) => [created, ...prev]);
    setSelectedId(created.id);
    setTitle('');
    setFeed('');
    setUrl('');
    setSummary('');
    setShowAdd(false);
  };

  return (
    <div
      className={`flex h-full overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      {/* Feed / Article List */}
      <aside
        className={`flex w-72 shrink-0 flex-col border-r ${theme.window?.border || ''}`}
      >
        <div className={`flex flex-col gap-2 border-b p-3 ${appTheme.toolbar}`}>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-sm font-semibold">News Reader</h1>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => loadFeed(activeSource)}
                disabled={loading}
                aria-label="Refresh feed"
                className={`rounded px-2 py-1 text-xs font-medium disabled:opacity-50 ${appTheme.button}`}
              >
                {loading ? '...' : 'Refresh'}
              </button>
              <button
                type="button"
                onClick={() => setShowAdd((v) => !v)}
                className={`rounded px-2 py-1 text-xs font-medium ${appTheme.button}`}
              >
                {showAdd ? 'Close' : '+ Add'}
              </button>
            </div>
          </div>

          {/* Live Sources */}
          <div
            role="group"
            aria-label="Live news sources"
            className="flex flex-wrap gap-1"
          >
            {FEED_SOURCES.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => loadFeed(src.id)}
                disabled={loading}
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  activeSource === src.id
                    ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                    : appTheme.button_subtle_hover
                }`}
              >
                {src.label}
              </button>
            ))}
          </div>

          <div className="flex gap-1 text-xs">
            {[
              { id: 'all', label: 'All' },
              { id: 'unread', label: 'Unread' },
              { id: 'bookmarked', label: 'Saved' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={view === item.id}
                onClick={() => setView(item.id)}
                className={`rounded px-2 py-0.5 font-medium ${
                  view === item.id
                    ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                    : appTheme.button_subtle_hover
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search articles..."
            aria-label="Search articles"
            className={`w-full rounded border px-2 py-1 text-xs ${appTheme.input}`}
          />
          {feedError && (
            <p role="alert" className="text-[11px] text-red-500">
              {feedError}
            </p>
          )}
        </div>

        <ul className="flex-1 space-y-1 overflow-y-auto p-2">
          {visible.length === 0 ? (
            <li className={`p-3 text-center text-xs ${appTheme.text_subtle}`}>
              No articles in this view.
            </li>
          ) : (
            visible.map((article) => (
              <li key={article.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(article.id)}
                  className={`flex w-full flex-col gap-0.5 rounded-lg p-2 text-left text-xs ${
                    selectedId === article.id
                      ? appTheme.toolbar_button_active ||
                        'bg-blue-600 text-white'
                      : appTheme.button_subtle_hover
                  }`}
                >
                  <span className="flex items-center justify-between gap-1 opacity-75">
                    <span className="truncate">{article.feed}</span>
                    {article.bookmarked && <span aria-label="Saved">★</span>}
                  </span>
                  <span
                    className={`truncate text-sm ${article.read ? 'font-normal opacity-80' : 'font-semibold'}`}
                  >
                    {article.title}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>

      {/* Reading Pane / Add Form */}
      <main className="flex-1 overflow-y-auto p-5">
        {showAdd ? (
          <form onSubmit={handleAdd} className="mx-auto max-w-md space-y-3">
            <h2 className="text-lg font-semibold">Add Article / Feed Item</h2>
            {error && (
              <p role="alert" className="text-xs text-red-500">
                {error}
              </p>
            )}
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Article title"
              aria-label="Article title"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <input
              type="text"
              value={feed}
              onChange={(e) => setFeed(e.target.value)}
              placeholder="Source / feed name"
              aria-label="Source name"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <input
              type="url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://example.com/article"
              aria-label="Article URL"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <textarea
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              placeholder="Summary or notes..."
              aria-label="Article summary"
              rows={4}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <button
              type="submit"
              className={`rounded-lg px-4 py-2 text-sm font-medium ${appTheme.button}`}
            >
              Save Article
            </button>
          </form>
        ) : selected ? (
          <article className="mx-auto max-w-lg space-y-4">
            <div className="space-y-1">
              <div className={`text-xs ${appTheme.text_subtle}`}>
                {selected.feed} · {selected.publishedAt}
              </div>
              <h2 className="text-xl font-bold">{selected.title}</h2>
            </div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed">
              {selected.summary}
            </p>
            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => toggleField(selected.id, 'read')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
              >
                {selected.read ? 'Mark unread' : 'Mark read'}
              </button>
              <button
                type="button"
                onClick={() => toggleField(selected.id, 'bookmarked')}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
              >
                {selected.bookmarked ? 'Unsave' : 'Bookmark'}
              </button>
              {selected.url && isSafeWebUrl(selected.url) && (
                <a
                  href={selected.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
                >
                  Open link
                </a>
              )}
              <button
                type="button"
                onClick={() => handleDelete(selected.id)}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>
          </article>
        ) : (
          <div
            className={`flex h-full items-center justify-center text-sm ${appTheme.text_subtle}`}
          >
            Select an article to read.
          </div>
        )}
      </main>
    </div>
  );
}

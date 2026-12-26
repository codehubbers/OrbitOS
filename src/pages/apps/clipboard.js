import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export const CLIPBOARD_STORAGE_KEY = 'orbitos_clipboard_history';

function loadItems() {
  try {
    const raw = window.localStorage.getItem(CLIPBOARD_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveItems(items) {
  try {
    window.localStorage.setItem(CLIPBOARD_STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* ignore blocked storage */
  }
}

export default function ClipboardApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [items, setItems] = useState([]);
  const [hydrated, setHydrated] = useState(false);
  const [draft, setDraft] = useState('');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState(null);

  useEffect(() => {
    setItems(loadItems());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveItems(items);
  }, [items, hydrated]);

  const addItem = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setItems((prev) =>
      [
        {
          id: `clip_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          text,
          pinned: false,
          createdAt: new Date().toISOString(),
        },
        ...prev.filter((i) => i.text !== text),
      ].slice(0, 50),
    );
    setDraft('');
  };

  const copyItem = async (item) => {
    try {
      await navigator.clipboard?.writeText?.(item.text);
    } catch {
      /* clipboard permission may be denied in headless tests */
    }
    setCopiedId(item.id);
    setTimeout(
      () => setCopiedId((cur) => (cur === item.id ? null : cur)),
      1500,
    );
  };

  const togglePin = (id) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, pinned: !item.pinned } : item,
      ),
    );
  };

  const deleteItem = (id) => {
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const clearUnpinned = () => {
    setItems((prev) => prev.filter((item) => item.pinned));
  };

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items
      .filter((i) => !q || i.text.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [items, query]);

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 ${appTheme.toolbar}`}
      >
        <h1 className="text-sm font-semibold">
          Clipboard History ({items.length})
        </h1>
        <div className="flex items-center gap-2">
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search clips..."
            aria-label="Search clipboard history"
            className={`w-40 rounded-lg border px-2.5 py-1 text-xs ${appTheme.input}`}
          />
          <button
            type="button"
            onClick={clearUnpinned}
            disabled={items.every((i) => i.pinned)}
            className={`rounded-lg px-2.5 py-1 text-xs font-medium disabled:opacity-40 ${appTheme.button}`}
          >
            Clear unpinned
          </button>
        </div>
      </div>

      <form onSubmit={addItem} className="flex gap-2 border-b p-3">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Save a snippet to clipboard history..."
          aria-label="New clipboard snippet"
          className={`flex-1 rounded-lg border px-3 py-1.5 text-sm ${appTheme.input}`}
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          className={`rounded-lg px-4 py-1.5 text-sm font-medium disabled:opacity-40 ${appTheme.button}`}
        >
          Save
        </button>
      </form>

      <div className="flex-1 overflow-y-auto p-3">
        {visible.length === 0 ? (
          <p className={`py-10 text-center text-sm ${appTheme.text_subtle}`}>
            No clipboard items saved yet.
          </p>
        ) : (
          <ul className="space-y-2">
            {visible.map((item) => (
              <li
                key={item.id}
                className={`flex items-start gap-2 rounded-xl border p-3 ${appTheme.table}`}
              >
                <div className="min-w-0 flex-1">
                  <pre className="whitespace-pre-wrap break-words font-mono text-xs">
                    {item.text}
                  </pre>
                  {item.pinned && (
                    <span
                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] ${appTheme.badge}`}
                    >
                      Pinned
                    </span>
                  )}
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => copyItem(item)}
                    className={`rounded px-2 py-1 text-xs ${appTheme.button}`}
                  >
                    {copiedId === item.id ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={() => togglePin(item.id)}
                    className={`rounded px-2 py-1 text-xs ${appTheme.button_subtle_hover}`}
                  >
                    {item.pinned ? 'Unpin' : 'Pin'}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteItem(item.id)}
                    className="rounded px-2 py-1 text-xs text-red-500 hover:bg-red-500/10"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

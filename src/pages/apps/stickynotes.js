import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export const STICKY_NOTES_STORAGE_KEY = 'orbitos_sticky_notes';

const NOTE_COLORS = [
  {
    id: 'yellow',
    label: 'Yellow',
    bg: 'bg-yellow-200',
    border: 'border-yellow-400',
    text: 'text-yellow-950',
  },
  {
    id: 'blue',
    label: 'Blue',
    bg: 'bg-sky-200',
    border: 'border-sky-400',
    text: 'text-sky-950',
  },
  {
    id: 'green',
    label: 'Green',
    bg: 'bg-emerald-200',
    border: 'border-emerald-400',
    text: 'text-emerald-950',
  },
  {
    id: 'pink',
    label: 'Pink',
    bg: 'bg-pink-200',
    border: 'border-pink-400',
    text: 'text-pink-950',
  },
  {
    id: 'purple',
    label: 'Purple',
    bg: 'bg-purple-200',
    border: 'border-purple-400',
    text: 'text-purple-950',
  },
];

const colorStyle = (id) =>
  NOTE_COLORS.find((c) => c.id === id) || NOTE_COLORS[0];

function loadNotes() {
  try {
    const raw = window.localStorage.getItem(STICKY_NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveNotes(notes) {
  try {
    window.localStorage.setItem(
      STICKY_NOTES_STORAGE_KEY,
      JSON.stringify(notes),
    );
  } catch {
    /* ignore blocked storage */
  }
}

function createNote(color = 'yellow') {
  return {
    id: `sticky_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: '',
    body: '',
    color,
    pinned: false,
    checklist: [],
    updatedAt: new Date().toISOString(),
  };
}

export default function StickyNotesApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [notes, setNotes] = useState([]);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedColor, setSelectedColor] = useState('yellow');
  const [filterColor, setFilterColor] = useState('all');

  useEffect(() => {
    setNotes(loadNotes());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveNotes(notes);
  }, [notes, hydrated]);

  const addNote = () => {
    setNotes((prev) => [createNote(selectedColor), ...prev]);
  };

  const updateNote = (id, patch) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id
          ? { ...n, ...patch, updatedAt: new Date().toISOString() }
          : n,
      ),
    );
  };

  const deleteNote = (id) => {
    setNotes((prev) => prev.filter((n) => n.id !== id));
  };

  const visibleNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => filterColor === 'all' || n.color === filterColor)
      .filter(
        (n) =>
          !q ||
          n.title.toLowerCase().includes(q) ||
          n.body.toLowerCase().includes(q),
      )
      .sort((a, b) => Number(b.pinned) - Number(a.pinned));
  }, [notes, query, filterColor]);

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      {/* Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 ${appTheme.toolbar}`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={addNote}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${appTheme.button}`}
          >
            + New Note
          </button>
          <div
            role="group"
            aria-label="Default note color"
            className="flex items-center gap-1"
          >
            {NOTE_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                aria-label={`Use ${c.label} for new notes`}
                aria-pressed={selectedColor === c.id}
                onClick={() => setSelectedColor(c.id)}
                className={`h-5 w-5 rounded-full border ${c.bg} ${c.border} ${
                  selectedColor === c.id ? 'ring-2 ring-blue-500' : ''
                }`}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filterColor}
            onChange={(e) => setFilterColor(e.target.value)}
            aria-label="Filter by color"
            className={`rounded-lg border px-2 py-1 text-xs ${appTheme.input}`}
          >
            <option value="all">All colors</option>
            {NOTE_COLORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search notes..."
            aria-label="Search sticky notes"
            className={`w-40 rounded-lg border px-2.5 py-1 text-xs ${appTheme.input}`}
          />
        </div>
      </div>

      {/* Grid */}
      <div className="flex-1 overflow-y-auto p-4">
        {visibleNotes.length === 0 ? (
          <div className={`py-12 text-center text-sm ${appTheme.text_subtle}`}>
            No sticky notes yet. Click &ldquo;+ New Note&rdquo; to create one.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {visibleNotes.map((note) => {
              const style = colorStyle(note.color);
              return (
                <article
                  key={note.id}
                  className={`flex flex-col rounded-xl border p-3 shadow-sm ${style.bg} ${style.border} ${style.text}`}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={note.title}
                      onChange={(e) =>
                        updateNote(note.id, { title: e.target.value })
                      }
                      placeholder="Title..."
                      aria-label="Note title"
                      className="min-w-0 flex-1 bg-transparent text-sm font-semibold placeholder-black/40 focus:outline-none"
                    />
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateNote(note.id, { pinned: !note.pinned })
                        }
                        aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
                        aria-pressed={note.pinned}
                        className="rounded px-1.5 py-0.5 text-xs hover:bg-black/10"
                      >
                        {note.pinned ? 'Pinned' : 'Pin'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteNote(note.id)}
                        aria-label="Delete note"
                        className="rounded px-1.5 py-0.5 text-xs text-red-700 hover:bg-black/10"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <textarea
                    value={note.body}
                    onChange={(e) =>
                      updateNote(note.id, { body: e.target.value })
                    }
                    placeholder="Write a quick note..."
                    aria-label="Note body"
                    rows={4}
                    className="w-full flex-1 resize-none bg-transparent text-sm placeholder-black/40 focus:outline-none"
                  />
                  <div className="mt-2 flex items-center gap-1 border-t border-black/10 pt-2">
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        aria-label={`Change note color to ${c.label}`}
                        onClick={() => updateNote(note.id, { color: c.id })}
                        className={`h-3.5 w-3.5 rounded-full border ${c.bg} ${c.border} ${
                          note.color === c.id ? 'ring-1 ring-black/60' : ''
                        }`}
                      />
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

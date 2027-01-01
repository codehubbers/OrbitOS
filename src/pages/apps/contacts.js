import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export const CONTACTS_STORAGE_KEY = 'orbitos_contacts';

function loadContacts() {
  try {
    const raw = window.localStorage.getItem(CONTACTS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveContacts(list) {
  try {
    window.localStorage.setItem(CONTACTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    /* ignore blocked storage */
  }
}

function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function toVCard(contact) {
  return [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `FN:${contact.name}`,
    contact.email ? `EMAIL:${contact.email}` : '',
    contact.phone ? `TEL:${contact.phone}` : '',
    contact.company ? `ORG:${contact.company}` : '',
    contact.notes ? `NOTE:${contact.notes.replace(/\n/g, '\\n')}` : '',
    'END:VCARD',
  ]
    .filter(Boolean)
    .join('\n');
}

const EMPTY_FORM = {
  name: '',
  email: '',
  phone: '',
  company: '',
  notes: '',
  favorite: false,
};

export default function ContactsApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [contacts, setContacts] = useState([]);
  const [hydrated, setHydrated] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  useEffect(() => {
    setContacts(loadContacts());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) saveContacts(contacts);
  }, [contacts, hydrated]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts
      .filter((c) => !onlyFavs || c.favorite)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          (c.email || '').toLowerCase().includes(q) ||
          (c.company || '').toLowerCase().includes(q) ||
          (c.phone || '').toLowerCase().includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts, query, onlyFavs]);

  const selected = contacts.find((c) => c.id === selectedId) || null;

  const startAdd = () => {
    setSelectedId(null);
    setForm(EMPTY_FORM);
    setEditing(true);
  };

  const startEdit = (contact) => {
    setSelectedId(contact.id);
    setForm({
      name: contact.name || '',
      email: contact.email || '',
      phone: contact.phone || '',
      company: contact.company || '',
      notes: contact.notes || '',
      favorite: Boolean(contact.favorite),
    });
    setEditing(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    const name = form.name.trim();
    if (!name) return;

    if (selectedId) {
      setContacts((prev) =>
        prev.map((c) => (c.id === selectedId ? { ...c, ...form, name } : c)),
      );
    } else {
      const created = {
        id: `cnt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        ...form,
        name,
      };
      setContacts((prev) => [created, ...prev]);
      setSelectedId(created.id);
    }
    setEditing(false);
  };

  const handleDelete = (id) => {
    setContacts((prev) => prev.filter((c) => c.id !== id));
    if (selectedId === id) {
      setSelectedId(null);
      setEditing(false);
    }
  };

  const toggleFavorite = (id) => {
    setContacts((prev) =>
      prev.map((c) => (c.id === id ? { ...c, favorite: !c.favorite } : c)),
    );
  };

  const exportVCard = (contact) => {
    try {
      const blob = new Blob([toVCard(contact)], { type: 'text/vcard' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${contact.name.toLowerCase().replace(/\s+/g, '-')}.vcf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      /* ignore download error */
    }
  };

  return (
    <div
      className={`flex h-full overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      {/* Sidebar */}
      <aside
        className={`flex w-60 shrink-0 flex-col border-r ${theme.window?.border || ''}`}
      >
        <div className={`flex flex-col gap-2 border-b p-3 ${appTheme.toolbar}`}>
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-sm font-semibold">
              Contacts ({contacts.length})
            </h1>
            <button
              type="button"
              onClick={startAdd}
              className={`rounded-lg px-2.5 py-1 text-xs font-medium ${appTheme.button}`}
            >
              + New
            </button>
          </div>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search contacts..."
            aria-label="Search contacts"
            className={`w-full rounded-lg border px-2.5 py-1 text-xs ${appTheme.input}`}
          />
          <label className="flex items-center gap-1.5 text-xs">
            <input
              type="checkbox"
              checked={onlyFavs}
              onChange={(e) => setOnlyFavs(e.target.checked)}
            />
            <span>Favorites only</span>
          </label>
        </div>

        <ul className="flex-1 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <li className={`p-3 text-center text-xs ${appTheme.text_subtle}`}>
              No contacts found.
            </li>
          ) : (
            filtered.map((contact) => (
              <li key={contact.id}>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedId(contact.id);
                    setEditing(false);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm ${
                    selectedId === contact.id && !editing
                      ? appTheme.toolbar_button_active ||
                        'bg-blue-600 text-white'
                      : appTheme.button_subtle_hover
                  }`}
                >
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-semibold text-white">
                    {initials(contact.name)}
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    <span className="block truncate font-medium">
                      {contact.name}
                    </span>
                    {contact.company && (
                      <span className="block truncate text-xs opacity-70">
                        {contact.company}
                      </span>
                    )}
                  </span>
                  {contact.favorite && (
                    <span aria-label="Favorite" className="text-amber-400">
                      ★
                    </span>
                  )}
                </button>
              </li>
            ))
          )}
        </ul>
      </aside>

      {/* Main Detail / Form */}
      <main className="flex-1 overflow-y-auto p-5">
        {editing ? (
          <form onSubmit={handleSave} className="mx-auto max-w-md space-y-3">
            <h2 className="text-lg font-semibold">
              {selectedId ? 'Edit Contact' : 'New Contact'}
            </h2>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="Full name"
              aria-label="Full name"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              placeholder="Email address"
              aria-label="Email address"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="Phone number"
              aria-label="Phone number"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <input
              type="text"
              value={form.company}
              onChange={(e) => setForm({ ...form, company: e.target.value })}
              placeholder="Company"
              aria-label="Company"
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <textarea
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="Notes"
              aria-label="Contact notes"
              rows={3}
              className={`w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={form.favorite}
                onChange={(e) =>
                  setForm({ ...form, favorite: e.target.checked })
                }
              />
              <span>Mark as favorite</span>
            </label>
            <div className="flex gap-2">
              <button
                type="submit"
                className={`rounded-lg px-4 py-2 text-sm font-medium ${appTheme.button}`}
              >
                Save Contact
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className={`rounded-lg px-4 py-2 text-sm ${appTheme.button_subtle_hover}`}
              >
                Cancel
              </button>
            </div>
          </form>
        ) : selected ? (
          <div className="mx-auto max-w-md space-y-4">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-full bg-blue-600 text-xl font-bold text-white">
                {initials(selected.name)}
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-xl font-bold">{selected.name}</h2>
                {selected.company && (
                  <p className={`text-sm ${appTheme.text_subtle}`}>
                    {selected.company}
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => toggleFavorite(selected.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
              >
                {selected.favorite ? 'Unfavorite' : 'Favorite'}
              </button>
              <button
                type="button"
                onClick={() => startEdit(selected)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => exportVCard(selected)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
              >
                Export vCard
              </button>
              <button
                type="button"
                onClick={() => handleDelete(selected.id)}
                className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Delete
              </button>
            </div>

            <dl
              className={`space-y-3 rounded-xl border p-4 text-sm ${appTheme.table}`}
            >
              {selected.email && (
                <div>
                  <dt className={`text-xs uppercase ${appTheme.text_subtle}`}>
                    Email
                  </dt>
                  <dd>{selected.email}</dd>
                </div>
              )}
              {selected.phone && (
                <div>
                  <dt className={`text-xs uppercase ${appTheme.text_subtle}`}>
                    Phone
                  </dt>
                  <dd>{selected.phone}</dd>
                </div>
              )}
              {selected.notes && (
                <div>
                  <dt className={`text-xs uppercase ${appTheme.text_subtle}`}>
                    Notes
                  </dt>
                  <dd className="whitespace-pre-wrap">{selected.notes}</dd>
                </div>
              )}
            </dl>
          </div>
        ) : (
          <div
            className={`flex h-full flex-col items-center justify-center gap-3 text-center text-sm ${appTheme.text_subtle}`}
          >
            <p>Select a contact or create a new one.</p>
            <button
              type="button"
              onClick={startAdd}
              className={`rounded-lg px-4 py-2 text-sm font-medium ${appTheme.button}`}
            >
              + New Contact
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

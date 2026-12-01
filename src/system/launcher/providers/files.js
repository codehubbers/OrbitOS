// Launcher provider: the signed-in user's files (own and shared).
//
// Searches by name through /api/files?search= (metadata only, so audio and
// images aren't downloaded). Text files open in Notes; anything else opens
// the File Manager.

const TEXT_MIME = /^(text\/|application\/(json|xml|javascript))/i;
const TEXT_EXT =
  /\.(txt|md|markdown|json|js|jsx|ts|tsx|css|html?|xml|csv|log)$/i;

export const isTextFile = (file) =>
  TEXT_MIME.test(file.mimeType || '') || TEXT_EXT.test(file.name || '');

async function openInNotes(file, { dispatch, apps }) {
  const res = await fetch(`/api/files/${encodeURIComponent(file._id)}`);
  if (!res.ok) throw new Error(`Couldn't open ${file.name}`);
  const content = await res.text();
  const note = { _id: file._id, name: file.name, content };
  // Notes reads this on mount and listens for notes-load when already open.
  try {
    localStorage.setItem('orbitos-current-note', JSON.stringify(note));
  } catch {
    // Storage blocked: the notes-load event below still works if Notes is open.
  }
  const notes = apps.find((a) => a.id === 'notes');
  if (notes) {
    dispatch({ type: 'OPEN_APP', payload: notes });
    dispatch({ type: 'SET_ACTIVE_APP', payload: notes.id });
  }
  window.dispatchEvent(new CustomEvent('notes-load', { detail: { note } }));
}

function openFileManager({ dispatch, apps }) {
  const manager = apps.find((a) => a.id === 'filemanager');
  if (!manager) return;
  dispatch({ type: 'OPEN_APP', payload: manager });
  dispatch({ type: 'SET_ACTIVE_APP', payload: manager.id });
}

const toItem = (file) => ({
  id: String(file._id),
  title: file.name,
  subtitle: 'launcher.kinds.file',
  icon: isTextFile(file) ? '📝' : '📄',
  data: { _id: file._id, name: file.name, mimeType: file.mimeType },
  run: (ctx) =>
    isTextFile(file) ? openInNotes(file, ctx) : openFileManager(ctx),
});

const filesProvider = {
  id: 'files',
  label: 'launcher.groups.files',
  weight: -20,
  debounceMs: 150,
  minQueryLength: 2,
  search: async (query, { signal, signedIn } = {}) => {
    if (!signedIn) return [];
    const res = await fetch(
      `/api/files?search=${encodeURIComponent(query.trim())}`,
      { signal },
    );
    if (!res.ok) return [];
    const { files = [] } = await res.json();
    return files.map(toItem);
  },
  restore: (saved) => (saved?.data?._id ? toItem(saved.data) : null),
};

export default filesProvider;

// Spotlight-style launcher (#96): ranking, shortcut, providers, the overlay
// and the files search API.
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { fuzzyScore } from '@/lib/fuzzy';
import {
  MAX_RECENTS,
  isEditableTarget,
  matchesShortcut,
  pushRecent,
  rankResults,
  readRecents,
} from '@/system/launcher/search';
import LauncherRegistry from '@/system/launcher';
import commandsProvider from '@/system/launcher/providers/commands';
import filesProvider, { isTextFile } from '@/system/launcher/providers/files';
import Launcher from '@/components/Launcher';
import filesHandler, { escapeRegex } from '@/pages/api/files/index';
import en from '@/locales/en.json';

// --- mocks ----------------------------------------------------------------

const mockDispatch = jest.fn();
const mockSwitchTheme = jest.fn();
const mockLock = jest.fn();
const mockLogout = jest.fn();
let mockUser = { _id: 'user-1', preferences: {} };

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: mockDispatch }),
}));
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, logout: mockLogout }),
}));
jest.mock('@/context/LockContext', () => ({
  useLock: () => ({ lock: mockLock }),
}));
jest.mock('@/context/SettingsContext', () => ({
  useSettings: () => ({
    wallpaper: '/a.jpg',
    availableWallpapers: ['/a.jpg', '/b.jpg'],
    changeWallpaper: jest.fn(),
  }),
}));
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: { window: { bg: '', border: '', text: '' }, app: {} },
    currentTheme: 'light',
    switchTheme: mockSwitchTheme,
    themes: [
      { id: 'light', name: 'Light' },
      { id: 'dark', name: 'Dark' },
    ],
  }),
}));
jest.mock('@/context/I18nContext', () => {
  const messages = jest.requireActual('@/locales/en.json');
  const t = (key, vars = {}) => {
    const value = key
      .split('.')
      .reduce((node, part) => (node ? node[part] : undefined), messages);
    if (typeof value !== 'string') return key;
    return value.replace(/{{(\w+)}}/g, (_, k) => vars[k] ?? '');
  };
  return { useI18n: () => ({ t }) };
});
jest.mock('@/system/services/AppRegistry', () => ({
  __esModule: true,
  default: {
    getAllApps: () => [
      { id: 'notes', name: 'Notes', icon: '/icons/apps/notes.svg' },
      {
        id: 'monitor',
        name: 'System Monitor',
        icon: '/icons/apps/monitor.svg',
      },
      { id: 'filemanager', name: 'File Manager', icon: '/icons/apps/fm.svg' },
      { id: 'settings', name: 'Settings', icon: '/icons/apps/settings.svg' },
    ],
  },
}));
jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/gridfs', () => ({ deleteStoredBytes: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  verifyToken: jest.fn().mockResolvedValue({ _id: 'user-1' }),
}));
jest.mock('@/models/File', () => {
  const File = jest.fn();
  File.find = jest.fn();
  return { __esModule: true, default: File };
});
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));
jest.mock('@/lib/storageQuota', () => ({
  existingFileBytes: jest.fn(),
  getUserStorageSummary: jest.fn(),
  isValidStoredSize: jest.fn(),
  quotaExceededPayload: jest.fn(),
  resolveMissingFileSizes: jest.fn(),
}));

const ctrlSpace = (target = document.body, extra = {}) =>
  fireEvent.keyDown(target, {
    key: ' ',
    code: 'Space',
    ctrlKey: true,
    ...extra,
  });

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  mockUser = { _id: 'user-1', preferences: {} };
  global.fetch = jest.fn();
});

// --- ranking ----------------------------------------------------------------

describe('fuzzyScore', () => {
  it('prefers exact, then prefix, then word start, then substring, then letters in order', () => {
    const exact = fuzzyScore('notes', 'Notes');
    const prefix = fuzzyScore('not', 'Notes');
    const word = fuzzyScore('mon', 'System Monitor');
    const sub = fuzzyScore('ito', 'System Monitor');
    const loose = fuzzyScore('stmn', 'System Monitor');
    expect(exact).toBeGreaterThan(prefix);
    expect(prefix).toBeGreaterThan(word);
    expect(word).toBeGreaterThan(sub);
    expect(sub).toBeGreaterThan(loose);
    expect(loose).toBeGreaterThan(0);
  });

  it('matches initials and ignores case and accents', () => {
    expect(fuzzyScore('sm', 'System Monitor')).not.toBeNull();
    expect(fuzzyScore('CAFE', 'café notes')).not.toBeNull();
  });

  it('returns null when the letters are not there', () => {
    expect(fuzzyScore('xyz', 'Notes')).toBeNull();
  });
});

describe('rankResults', () => {
  it('ranks across providers, applies weights and drops non-matches', () => {
    const results = rankResults(
      [
        {
          provider: { id: 'apps', weight: 30 },
          items: [
            { id: 'notes', title: 'Notes' },
            { id: 'x', title: 'Weather' },
          ],
        },
        {
          provider: { id: 'files', weight: -20 },
          items: [{ id: 'f1', title: 'notes.txt' }],
        },
      ],
      'notes',
    );
    expect(results.map((r) => r.key)).toEqual(['apps:notes', 'files:f1']);
  });

  it('translates i18n titles before scoring', () => {
    const [first] = rankResults(
      [{ provider: { id: 'c' }, items: [{ id: 'lock', title: 'k.lock' }] }],
      'lock',
      (key) => (key === 'k.lock' ? 'Lock screen' : key),
    );
    expect(first.title).toBe('Lock screen');
  });
});

// --- shortcut ---------------------------------------------------------------

describe('shortcut handling', () => {
  it('matches Ctrl+Space, and Cmd+Space as the Mac equivalent', () => {
    expect(matchesShortcut({ key: ' ', ctrlKey: true })).toBe(true);
    expect(matchesShortcut({ key: ' ', metaKey: true })).toBe(true);
    expect(matchesShortcut({ key: ' ', ctrlKey: true, shiftKey: true })).toBe(
      false,
    );
    expect(matchesShortcut({ key: 'k', altKey: true }, 'Alt+K')).toBe(true);
  });

  it('treats text fields and editors as editable, buttons as not', () => {
    expect(isEditableTarget({ tagName: 'TEXTAREA' })).toBe(true);
    expect(isEditableTarget({ tagName: 'INPUT', type: 'text' })).toBe(true);
    expect(isEditableTarget({ tagName: 'DIV', isContentEditable: true })).toBe(
      true,
    );
    expect(isEditableTarget({ tagName: 'INPUT', type: 'checkbox' })).toBe(
      false,
    );
    expect(isEditableTarget({ tagName: 'BUTTON' })).toBe(false);
  });
});

describe('recent items', () => {
  it('keeps a short, de-duplicated list per user', () => {
    for (let i = 0; i < MAX_RECENTS + 2; i += 1) {
      pushRecent(localStorage, 'u1', { providerId: 'apps', id: `a${i}` });
    }
    pushRecent(localStorage, 'u1', { providerId: 'apps', id: 'a3' });
    const recents = readRecents(localStorage, 'u1');
    expect(recents).toHaveLength(MAX_RECENTS);
    expect(recents[0].id).toBe('a3');
    expect(new Set(recents.map((r) => r.id)).size).toBe(MAX_RECENTS);
    expect(readRecents(localStorage, 'someone-else')).toEqual([]);
  });
});

// --- providers ------------------------------------------------------------

describe('providers', () => {
  it('registers the built-in providers', () => {
    expect(LauncherRegistry.getAll().map((p) => p.id)).toEqual(
      expect.arrayContaining(['apps', 'commands', 'files']),
    );
    expect(() => LauncherRegistry.register({ id: 'bad' })).toThrow();
  });

  it('runs commands against the context', () => {
    const ctx = {
      currentTheme: 'dark',
      switchTheme: jest.fn(),
      themes: [{ id: 'nord', name: 'Nord' }],
    };
    const items = commandsProvider.search('', ctx);
    items.find((c) => c.id === 'toggle-dark-mode').run(ctx);
    expect(ctx.switchTheme).toHaveBeenCalledWith('light');
    items.find((c) => c.id === 'theme-nord').run(ctx);
    expect(ctx.switchTheme).toHaveBeenCalledWith('nord');
  });

  it('searches files only when signed in, and opens text files in Notes', async () => {
    expect(await filesProvider.search('rep', { signedIn: false })).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();

    fetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        files: [{ _id: 'f1', name: 'report.md', mimeType: 'text/plain' }],
      }),
    });
    const [item] = await filesProvider.search('rep', { signedIn: true });
    expect(fetch).toHaveBeenCalledWith(
      '/api/files?search=rep',
      expect.any(Object),
    );

    fetch.mockResolvedValueOnce({ ok: true, text: async () => '# Report' });
    const dispatch = jest.fn();
    const loaded = jest.fn();
    window.addEventListener('notes-load', loaded);
    await item.run({ dispatch, apps: [{ id: 'notes', name: 'Notes' }] });
    window.removeEventListener('notes-load', loaded);

    expect(dispatch).toHaveBeenCalledWith({
      type: 'OPEN_APP',
      payload: { id: 'notes', name: 'Notes' },
    });
    expect(loaded.mock.calls[0][0].detail.note).toMatchObject({
      name: 'report.md',
      content: '# Report',
    });
    expect(isTextFile({ name: 'song.mp3', mimeType: 'audio/mpeg' })).toBe(
      false,
    );
  });
});

// --- the overlay -----------------------------------------------------------

describe('<Launcher />', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const input = () => screen.getByRole('combobox');

  it('opens with Ctrl+Space and closes with Escape', () => {
    render(<Launcher />);
    expect(screen.queryByRole('dialog')).toBeNull();
    ctrlSpace();
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(document.activeElement).toBe(input());
    fireEvent.keyDown(input(), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('does not open while typing in a text field, or when disabled', () => {
    const { rerender } = render(
      <>
        <textarea data-testid="editor" />
        <Launcher />
      </>,
    );
    ctrlSpace(screen.getByTestId('editor'));
    expect(screen.queryByRole('dialog')).toBeNull();

    rerender(<Launcher disabled />);
    ctrlSpace();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('finds an app, moves with the arrow keys and opens it with Enter', () => {
    render(<Launcher />);
    ctrlSpace();
    fireEvent.change(input(), { target: { value: 'mon' } });
    const options = screen.getAllByRole('option');
    expect(options[0].textContent).toContain('System Monitor');
    expect(options[0].getAttribute('aria-selected')).toBe('true');

    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'OPEN_APP',
      payload: expect.objectContaining({ id: 'monitor' }),
    });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('runs commands from the keyboard', () => {
    render(<Launcher />);
    ctrlSpace();
    fireEvent.change(input(), { target: { value: 'lock' } });
    fireEvent.keyDown(input(), { key: 'Enter' });
    expect(mockLock).toHaveBeenCalled();
  });

  it('wraps around with ArrowUp', () => {
    render(<Launcher />);
    ctrlSpace();
    fireEvent.change(input(), { target: { value: 'e' } });
    const count = screen.getAllByRole('option').length;
    fireEvent.keyDown(input(), { key: 'ArrowUp' });
    expect(
      screen.getAllByRole('option')[count - 1].getAttribute('aria-selected'),
    ).toBe('true');
  });

  it('shows recent items when the query is empty', () => {
    render(<Launcher />);
    ctrlSpace();
    fireEvent.change(input(), { target: { value: 'settings' } });
    fireEvent.keyDown(input(), { key: 'Enter' });

    ctrlSpace();
    const [recent] = screen.getAllByRole('option');
    expect(recent.textContent).toContain('Settings');
  });

  it('debounces file searches and shows the results', async () => {
    fetch.mockResolvedValue({
      ok: true,
      json: async () => ({ files: [{ _id: 'f1', name: 'monthly.txt' }] }),
    });
    render(<Launcher />);
    ctrlSpace();
    fireEvent.change(input(), { target: { value: 'mo' } });
    fireEvent.change(input(), { target: { value: 'mon' } });
    fireEvent.change(input(), { target: { value: 'mont' } });
    expect(fetch).not.toHaveBeenCalled();

    await act(async () => {
      jest.advanceTimersByTime(filesProvider.debounceMs);
    });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe('/api/files?search=mont');
    expect(screen.getByText('monthly.txt')).toBeTruthy();
  });

  it('says so when nothing matches', () => {
    render(<Launcher />);
    ctrlSpace();
    fireEvent.change(input(), { target: { value: 'zzzz' } });
    expect(screen.getByText(en.launcher.noResults)).toBeTruthy();
  });
});

// --- files search API -------------------------------------------------------

describe('GET /api/files?search=', () => {
  const File = jest.requireMock('@/models/File').default;
  const res = () => ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    setHeader: jest.fn(),
  });
  const chain = (files) => {
    const q = {};
    for (const m of ['select', 'sort', 'limit']) q[m] = jest.fn(() => q);
    q.lean = jest.fn().mockResolvedValue(files);
    return q;
  };

  it('searches the user’s files by escaped name, metadata only', async () => {
    const query = chain([{ _id: 'f1', name: 'a.b' }]);
    File.find.mockReturnValue(query);
    const r = res();
    await filesHandler({ method: 'GET', query: { search: ' a.b ' } }, r);
    expect(File.find).toHaveBeenCalledWith({
      $or: [{ owner: 'user-1' }, { 'collaborators.user': 'user-1' }],
      name: { $regex: 'a\\.b', $options: 'i' },
    });
    expect(query.select).toHaveBeenCalledWith(
      'name mimeType lastModified owner',
    );
    expect(query.limit).toHaveBeenCalledWith(20);
    expect(r.json).toHaveBeenCalledWith({
      files: [{ _id: 'f1', name: 'a.b' }],
    });
  });

  it('rejects odd input and skips empty searches', async () => {
    const r1 = res();
    await filesHandler({ method: 'GET', query: { search: ['a', 'b'] } }, r1);
    expect(r1.status).toHaveBeenCalledWith(400);
    const r2 = res();
    await filesHandler(
      { method: 'GET', query: { search: 'x'.repeat(101) } },
      r2,
    );
    expect(r2.status).toHaveBeenCalledWith(400);
    const r3 = res();
    await filesHandler({ method: 'GET', query: { search: '   ' } }, r3);
    expect(r3.json).toHaveBeenCalledWith({ files: [] });
    expect(File.find).not.toHaveBeenCalled();
    expect(escapeRegex('(.*)')).toBe('\\(\\.\\*\\)');
  });
});

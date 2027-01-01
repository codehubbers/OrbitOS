// #143: Settings with sidebar navigation, search and toggle switches.
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import SettingsApp, { COMPACT_WIDTH } from '@/pages/apps/settings';
import { getPalette } from '@/components/settings/palette';
import themeRegistry from '@/themes/ThemeRegistry';
import {
  CATEGORIES,
  SETTINGS_INDEX,
  searchSettings,
} from '@/components/settings/settingsIndex';

const mockSwitchTheme = jest.fn();
const mockChangeWallpaper = jest.fn();
const mockChangeReduceMotion = jest.fn();
const mockRefreshUser = jest.fn();
let mockUser;
let mockCurrentTheme;
let mockReduceMotion = false;

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: { id: mockCurrentTheme, name: 'Light Mode', app: {} },
    currentTheme: mockCurrentTheme,
    switchTheme: mockSwitchTheme,
    themes: [
      { id: 'light', name: 'Light Mode' },
      { id: 'dark', name: 'Dark Theme' },
      { id: 'highContrast', name: 'High Contrast Theme' },
    ],
  }),
}));
jest.mock('@/context/SettingsContext', () => ({
  useSettings: () => ({
    wallpaper: '/backgrounds/a.jpg',
    changeWallpaper: mockChangeWallpaper,
    reduceMotion: mockReduceMotion,
    changeReduceMotion: mockChangeReduceMotion,
    availableWallpapers: ['/backgrounds/a.jpg', '/backgrounds/b.jpg'],
  }),
}));
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, refreshUser: mockRefreshUser }),
}));
jest.mock('@/context/I18nContext', () => ({
  useI18n: () => ({
    locale: 'en',
    locales: [
      { id: 'en', name: 'English' },
      { id: 'de', name: 'Deutsch' },
    ],
    setLocale: jest.fn(async () => true),
    t: (key) => key,
  }),
}));

// Lets a test pretend the Settings window has a given width.
let resizeCallbacks = [];
class MockResizeObserver {
  constructor(callback) {
    this.callback = callback;
    resizeCallbacks.push(callback);
  }
  observe() {}
  disconnect() {}
}
const setWindowWidth = (width) =>
  act(() => {
    resizeCallbacks.forEach((cb) => cb([{ contentRect: { width } }]));
  });

const nav = () =>
  screen.getByRole('navigation', { name: 'Settings categories' });
const openCategory = (label) =>
  fireEvent.click(within(nav()).getByRole('button', { name: label }));

beforeEach(() => {
  jest.clearAllMocks();
  resizeCallbacks = [];
  global.ResizeObserver = MockResizeObserver;
  Element.prototype.scrollIntoView = jest.fn();
  mockCurrentTheme = 'light';
  mockReduceMotion = false;
  mockUser = {
    username: 'ada',
    displayName: 'Ada Lovelace',
    email: 'ada@example.com',
    createdAt: '2026-01-15T10:00:00.000Z',
    preferences: { sound: { startupSound: false } },
  };
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: async () => ({ connected: false }) }),
  );
});

describe('settings index', () => {
  it('puts every setting in a known category', () => {
    const ids = CATEGORIES.map((c) => c.id);
    SETTINGS_INDEX.forEach((s) => expect(ids).toContain(s.category));
  });

  it('finds settings by title, keyword or category name', () => {
    expect(searchSettings('dark').map((s) => s.id)).toEqual(['theme']);
    expect(searchSettings('PASSWORD').map((s) => s.id)).toEqual(['password']);
    expect(searchSettings('privacy').map((s) => s.id)).toEqual([
      'lock-after',
      'analytics',
      'error-reporting',
    ]);
    expect(searchSettings('sound startup').map((s) => s.id)).toEqual([
      'startup-sound',
    ]);
    expect(searchSettings('   ')).toEqual([]);
    expect(searchSettings('nothing-like-this')).toEqual([]);
  });

  it('has a palette for every theme and falls back to light', () => {
    expect(getPalette('dark').root).toMatch(/bg-/);
    expect(getPalette('highContrast').root).toMatch(/bg-black/);
    expect(getPalette('unknown')).toBe(getPalette('light'));
  });

  it('has its own palette for every registered theme', () => {
    themeRegistry
      .getAllThemes()
      .filter((t) => t.id !== 'light')
      .forEach((t) => expect(getPalette(t.id)).not.toBe(getPalette('light')));
  });
});

describe('SettingsApp', () => {
  it('shows the signed-in user and every category', () => {
    render(<SettingsApp />);
    expect(within(nav()).getByText('Ada Lovelace')).toBeInTheDocument();
    expect(within(nav()).getByText('ada@example.com')).toBeInTheDocument();
    CATEGORIES.forEach(({ label }) =>
      expect(
        within(nav()).getByRole('button', { name: label }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('Welcome back')).toBeInTheDocument();
    expect(within(nav()).getByRole('button', { name: 'Home' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('switches pages from the sidebar', () => {
    render(<SettingsApp />);
    openCategory('System');
    expect(
      screen.getByRole('heading', { level: 2, name: 'System' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('switch', { name: 'Auto save' }),
    ).toBeInTheDocument();
    expect(
      within(nav()).getByRole('button', { name: 'System' }),
    ).toHaveAttribute('aria-current', 'page');
    expect(
      within(nav()).getByRole('button', { name: 'Home' }),
    ).not.toHaveAttribute('aria-current');
  });

  it('flips a toggle switch', () => {
    render(<SettingsApp />);
    openCategory('System');
    const autoSave = screen.getByRole('switch', { name: 'Auto save' });
    expect(autoSave).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(autoSave);
    expect(autoSave).toHaveAttribute('aria-checked', 'true');
    // Switching away and back keeps the value for this session.
    openCategory('Home');
    openCategory('System');
    expect(screen.getByRole('switch', { name: 'Auto save' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('saves the startup sound to the account', async () => {
    render(<SettingsApp />);
    openCategory('Sound & notifications');
    await act(async () => {
      fireEvent.click(
        screen.getByRole('switch', { name: 'Play startup sound' }),
      );
    });
    const [url, options] = global.fetch.mock.calls.find(
      ([u]) => u === '/api/users/preferences',
    );
    expect(url).toBe('/api/users/preferences');
    expect(JSON.parse(options.body).preferences.sound.startupSound).toBe(true);
    expect(mockRefreshUser).toHaveBeenCalled();
  });

  it('saves "Lock after inactivity" with only the security key (#98)', async () => {
    mockUser.preferences.security = { lockAfterMinutes: 10 };
    render(<SettingsApp />);
    openCategory('Privacy & security');
    const select = screen.getByRole('combobox', {
      name: 'Lock after inactivity',
    });
    expect(select).toHaveValue('10');
    await act(async () => {
      fireEvent.change(select, { target: { value: '0' } });
    });
    const [, options] = global.fetch.mock.calls.find(
      ([u]) => u === '/api/users/preferences',
    );
    expect(JSON.parse(options.body)).toEqual({
      preferences: { security: { lockAfterMinutes: 0 } },
    });
    expect(mockRefreshUser).toHaveBeenCalled();
  });

  it('shows an error when the lock timeout fails to save', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false }));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    render(<SettingsApp />);
    openCategory('Privacy & security');
    await act(async () => {
      fireEvent.change(
        screen.getByRole('combobox', { name: 'Lock after inactivity' }),
        { target: { value: '5' } },
      );
    });
    expect(screen.getByRole('alert')).toHaveTextContent(
      "Couldn't save this setting",
    );
    console.error.mockRestore();
  });

  it('finds the lock timeout from search', () => {
    expect(searchSettings('idle').map((s) => s.id)).toContain('lock-after');
  });

  it('searches across categories and jumps to the result', () => {
    render(<SettingsApp />);
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Find a setting' }),
      {
        target: { value: 'wallpaper' },
      },
    );
    expect(
      screen.getByRole('heading', { name: 'Search results' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Wallpaper/ }));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Personalization' }),
    ).toBeInTheDocument();
    expect(document.getElementById('setting-wallpaper')).toBeTruthy();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    // The search is cleared once you land on the page.
    expect(
      screen.getByRole('searchbox', { name: 'Find a setting' }),
    ).toHaveValue('');
  });

  it('says so when nothing matches', () => {
    render(<SettingsApp />);
    fireEvent.change(
      screen.getByRole('searchbox', { name: 'Find a setting' }),
      {
        target: { value: 'zzz' },
      },
    );
    expect(screen.getByText(/No settings match/)).toBeInTheDocument();
  });

  it('picks a theme and a wallpaper', () => {
    render(<SettingsApp />);
    openCategory('Personalization');
    const themes = screen.getByRole('radiogroup', { name: 'Theme' });
    expect(
      within(themes).getByRole('radio', { name: /Light Mode/ }),
    ).toHaveAttribute('aria-checked', 'true');
    fireEvent.click(within(themes).getByRole('radio', { name: /Dark Theme/ }));
    expect(mockSwitchTheme).toHaveBeenCalledWith('dark');

    fireEvent.click(screen.getByRole('radio', { name: 'Wallpaper 2' }));
    expect(mockChangeWallpaper).toHaveBeenCalledWith('/backgrounds/b.jpg');
  });

  it('opens the change password form from Accounts', () => {
    render(<SettingsApp />);
    openCategory('Accounts');
    expect(screen.getByText('@ada')).toBeInTheDocument();
    expect(screen.getByText(/Member since/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Current password')).toBeNull();

    const toggle = screen.getByRole('button', { name: /^Password/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
  });

  it('opens the password form directly from a shortcut', () => {
    render(<SettingsApp />);
    fireEvent.click(screen.getByRole('button', { name: /Change password/ }));
    expect(
      screen.getByRole('heading', { level: 2, name: 'Accounts' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Current password')).toBeInTheDocument();
  });

  it('shows the local admin a note instead of the form', () => {
    mockUser = { username: 'local-admin', displayName: 'Local Admin' };
    render(<SettingsApp />);
    openCategory('Accounts');
    fireEvent.click(screen.getByRole('button', { name: /^Password/ }));
    expect(screen.getByText(/local admin, which has no password/)).toBeTruthy();
  });

  it('collapses the sidebar to icons in a narrow window', () => {
    render(<SettingsApp />);
    expect(screen.getByRole('searchbox')).toBeInTheDocument();

    setWindowWidth(COMPACT_WIDTH - 1);
    // Labels stay for screen readers, the search moves behind a button.
    expect(
      within(nav()).getByRole('button', { name: 'Accounts' }),
    ).toHaveAttribute('title', 'Accounts');
    expect(within(nav()).queryByText('ada@example.com')).toBeNull();
    expect(screen.queryByRole('searchbox')).toBeNull();

    fireEvent.click(
      within(nav()).getByRole('button', { name: 'Find a setting' }),
    );
    expect(screen.getByRole('searchbox')).toBeInTheDocument();

    setWindowWidth(COMPACT_WIDTH + 100);
    expect(within(nav()).getByText('ada@example.com')).toBeInTheDocument();
  });

  it('disconnects Google Drive through the logout endpoint', async () => {
    global.fetch = jest.fn((url) => {
      if (url === '/api/auth/status') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ connected: true }),
        });
      }
      if (url === '/api/auth/google/me') {
        return Promise.resolve({
          ok: true,
          json: async () => ({ email: 'ada@example.com' }),
        });
      }
      return Promise.resolve({ ok: true, json: async () => ({}) });
    });

    render(<SettingsApp />);
    openCategory('Integrations');

    const disconnect = await screen.findByRole('button', {
      name: 'Disconnect',
    });
    await act(async () => {
      fireEvent.click(disconnect);
    });

    expect(global.fetch).toHaveBeenCalledWith('/api/auth/google/logout', {
      method: 'POST',
    });
    expect(screen.getByRole('button', { name: 'Connect' })).toBeInTheDocument();
  });

  it('documents window and desktop keyboard shortcuts in System settings', () => {
    expect(searchSettings('keyboard').map((s) => s.id)).toContain(
      'keyboard-shortcuts',
    );

    render(<SettingsApp />);
    openCategory('System');

    expect(screen.getByText('Ctrl+Space')).toBeInTheDocument();
    expect(screen.getByText('Alt+Shift+W')).toBeInTheDocument();
    expect(screen.getByText('Alt+Shift+M')).toBeInTheDocument();
    expect(screen.getByText('Alt+Shift+Enter')).toBeInTheDocument();
    expect(screen.getByText('Alt+Shift+ArrowLeft')).toBeInTheDocument();
    expect(screen.getByText('Alt+Shift+ArrowRight')).toBeInTheDocument();
  });

  it('displays the configured launcher shortcut and wires Reduce Motion to SettingsContext', () => {
    mockUser.preferences.launcher = { shortcut: 'Alt+Space' };
    render(<SettingsApp />);
    openCategory('System');

    expect(screen.getByText('Alt+Space')).toBeInTheDocument();
    expect(screen.queryByText('Ctrl+Space')).toBeNull();

    fireEvent.click(screen.getByRole('switch', { name: /reduce motion/i }));
    expect(mockChangeReduceMotion).toHaveBeenCalledWith(true);
  });
});

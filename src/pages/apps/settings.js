// src/pages/apps/settings.js
//
// Settings: a sidebar with the signed-in user, search and categories, and
// one category page at a time on the right (#143).

import { useEffect, useRef, useState } from 'react';
import {
  CalendarDaysIcon,
  CheckIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
  XMarkIcon,
} from '@heroicons/react/24/outline';
import { useTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { WINDOW_SHORTCUTS } from '@/hooks/useWindowShortcuts';
import { DEFAULT_SHORTCUT } from '@/system/launcher/search';
import ChangePasswordForm from '@/components/settings/ChangePasswordForm';
import { usePalette } from '@/components/settings/palette';
import {
  Avatar,
  PageHeader,
  SettingGroup,
  SettingRow,
  Toggle,
} from '@/components/settings/SettingsUI';
import {
  CATEGORIES,
  SETTINGS_INDEX,
  categoryById,
  searchSettings,
} from '@/components/settings/settingsIndex';

// Below this width the sidebar shows icons only.
export const COMPACT_WIDTH = 720;

const setting = (id) => SETTINGS_INDEX.find((s) => s.id === id);

// Small previews for the theme picker.
const THEME_PREVIEWS = {
  light: { bg: 'bg-white', bar: 'bg-violet-500', line: 'bg-slate-200' },
  dark: { bg: 'bg-[#151722]', bar: 'bg-violet-400', line: 'bg-white/15' },
  highContrast: { bg: 'bg-black', bar: 'bg-yellow-400', line: 'bg-white' },
  nord: { bg: 'bg-[#2e3440]', bar: 'bg-[#88c0d0]', line: 'bg-[#4c566a]' },
  solarized: { bg: 'bg-[#fdf6e3]', bar: 'bg-[#268bd2]', line: 'bg-[#eee8d5]' },
  dracula: { bg: 'bg-[#282a36]', bar: 'bg-[#bd93f9]', line: 'bg-[#44475a]' },
};

const formatDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
};

function useContainerWidth(ref) {
  const [width, setWidth] = useState(Infinity);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(([entry]) =>
      setWidth(entry.contentRect.width),
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}

/* ---------------------------------------------------------------- pages */

function HomePage({ go }) {
  const p = usePalette();
  const { user } = useAuth();
  const { theme } = useTheme();
  const { wallpaper } = useSettings();
  const shortcuts = [
    {
      id: 'theme',
      value: theme?.name,
      to: 'personalization',
    },
    { id: 'wallpaper', value: 'Change background', to: 'personalization' },
    { id: 'password', value: 'Update your password', to: 'accounts' },
    { id: 'startup-sound', value: 'Sound settings', to: 'sound' },
  ];

  return (
    <>
      <div
        className={`mb-6 flex items-center gap-5 overflow-hidden rounded-2xl p-6 ${p.card}`}
      >
        <Avatar user={user} size="lg" />
        <div className="min-w-0">
          <p className={`text-sm ${p.muted}`}>Welcome back</p>
          <h2 className="truncate text-2xl font-semibold tracking-tight">
            {user?.displayName || user?.username || 'Guest'}
          </h2>
          {user?.email && (
            <p className={`truncate text-sm ${p.muted}`}>{user.email}</p>
          )}
        </div>
        <button
          type="button"
          onClick={() => go('accounts')}
          className={`ms-auto hidden shrink-0 rounded-lg px-4 py-2 text-sm font-medium sm:block ${p.secondary} ${p.focus}`}
        >
          Manage account
        </button>
      </div>

      <h3 className={`mb-2 px-1 text-sm font-semibold ${p.muted}`}>
        Recommended settings
      </h3>
      <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {shortcuts.map(({ id, value, to }) => {
          const { icon: Icon, title } = setting(id);
          return (
            <button
              key={id}
              type="button"
              onClick={() => go(to, id)}
              className={`group flex items-center gap-3 rounded-xl p-4 text-start transition-colors ${p.card} ${p.cardHover} ${p.focus}`}
            >
              {id === 'wallpaper' && wallpaper ? (
                <img
                  src={wallpaper}
                  alt=""
                  className="h-9 w-9 shrink-0 rounded-lg object-cover"
                />
              ) : (
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${p.iconWrap}`}
                >
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              )}
              <span className="min-w-0">
                <span className="block font-medium">{title}</span>
                <span className={`block truncate text-sm ${p.muted}`}>
                  {value}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}

function PersonalizationPage({ highlight }) {
  const p = usePalette();
  const { currentTheme, switchTheme, themes } = useTheme();
  const { wallpaper, changeWallpaper, availableWallpapers } = useSettings();
  const { locale, locales, setLocale, t } = useI18n();
  const [languageSaving, setLanguageSaving] = useState(false);
  const [languageError, setLanguageError] = useState('');

  // Language picker (#100) — switches the whole UI instantly and persists
  // the choice to the user's preferences when signed in.
  const handleLanguageChange = async (nextLocale) => {
    setLanguageSaving(true);
    setLanguageError('');
    try {
      const saved = await setLocale(nextLocale);
      if (!saved) setLanguageError(t('settings.languageSaveError'));
    } finally {
      setLanguageSaving(false);
    }
  };

  return (
    <>
      <SettingGroup title={t('settings.language')}>
        <SettingRow
          id="language"
          icon={setting('language').icon}
          title={t('settings.language')}
          description={t('settings.languageDescription')}
          highlighted={highlight === 'language'}
        >
          <select
            aria-label={t('settings.language')}
            value={locale}
            disabled={languageSaving}
            onChange={(event) => handleLanguageChange(event.target.value)}
            className={`rounded-lg px-2 py-1.5 text-sm ${p.input}`}
          >
            {locales.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </SettingRow>
        {languageError && (
          <p role="alert" className={`px-4 py-3 text-sm ${p.error}`}>
            {languageError}
          </p>
        )}
      </SettingGroup>

      <SettingGroup title="Theme">
        <SettingRow
          id="theme"
          icon={setting('theme').icon}
          title="Theme"
          description="Choose how windows and apps look"
          highlighted={highlight === 'theme'}
        />
        <div
          role="radiogroup"
          aria-label="Theme"
          className="grid grid-cols-1 gap-3 !border-t-0 px-4 pb-4 sm:grid-cols-3"
        >
          {themes.map((t) => {
            const preview = THEME_PREVIEWS[t.id] || THEME_PREVIEWS.light;
            const active = currentTheme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => switchTheme(t.id)}
                className={`rounded-xl p-2 text-start transition ${p.card} ${p.cardHover} ${
                  active ? p.selected : ''
                } ${p.focus}`}
              >
                <span
                  className={`mb-2 flex h-16 flex-col gap-1.5 rounded-lg p-2 ${preview.bg}`}
                  aria-hidden="true"
                >
                  <span className={`h-2 w-10 rounded-full ${preview.bar}`} />
                  <span className={`h-1.5 w-16 rounded-full ${preview.line}`} />
                  <span className={`h-1.5 w-12 rounded-full ${preview.line}`} />
                </span>
                <span className="flex items-center justify-between px-1 text-sm font-medium">
                  {t.name}
                  {active && (
                    <CheckIcon
                      className={`h-4 w-4 ${p.accentText}`}
                      aria-hidden="true"
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </SettingGroup>

      <SettingGroup title="Background">
        <SettingRow
          id="wallpaper"
          icon={setting('wallpaper').icon}
          title="Wallpaper"
          description="Pick a picture for your desktop"
          highlighted={highlight === 'wallpaper'}
        />
        <div
          role="radiogroup"
          aria-label="Wallpaper"
          className="grid grid-cols-2 gap-3 !border-t-0 px-4 pb-4 sm:grid-cols-3 lg:grid-cols-4"
        >
          {availableWallpapers.map((imgSrc, index) => {
            const active = wallpaper === imgSrc;
            return (
              <button
                key={imgSrc}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={`Wallpaper ${index + 1}`}
                onClick={() => changeWallpaper(imgSrc)}
                className={`relative overflow-hidden rounded-lg transition ${
                  active ? p.selected : 'opacity-90 hover:opacity-100'
                } ${p.focus}`}
              >
                <img src={imgSrc} alt="" className="h-20 w-full object-cover" />
                {active && (
                  <span className="absolute end-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-white text-violet-600 shadow">
                    <CheckIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </SettingGroup>
    </>
  );
}

function AccountsPage({ highlight }) {
  const p = usePalette();
  const { user } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(highlight === 'password');
  const memberSince = formatDate(user?.createdAt);

  useEffect(() => {
    if (highlight === 'password') setPasswordOpen(true);
  }, [highlight]);

  return (
    <>
      <div
        className={`mb-6 flex flex-col items-center gap-4 rounded-2xl p-6 text-center sm:flex-row sm:text-start ${p.card}`}
      >
        <Avatar user={user} size="lg" />
        <div className="min-w-0">
          <h3 className="truncate text-xl font-semibold">
            {user?.displayName || user?.username}
          </h3>
          {user?.username && (
            <p className={`text-sm ${p.muted}`}>@{user.username}</p>
          )}
          {user?.email && (
            <p className={`truncate text-sm ${p.muted}`}>{user.email}</p>
          )}
          {memberSince && (
            <p
              className={`mt-2 inline-flex items-center gap-1.5 text-xs ${p.muted}`}
            >
              <CalendarDaysIcon className="h-4 w-4" aria-hidden="true" />
              Member since {memberSince}
            </p>
          )}
        </div>
      </div>

      <SettingGroup title="Sign-in options">
        <div
          id="setting-password"
          className={highlight === 'password' ? p.highlight : ''}
        >
          <button
            type="button"
            aria-expanded={passwordOpen}
            aria-controls="password-panel"
            onClick={() => setPasswordOpen((open) => !open)}
            className={`flex w-full items-center gap-4 px-4 py-3.5 text-start ${p.cardHover} ${p.focus}`}
          >
            <span
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${p.iconWrap}`}
            >
              <KeyIconFor />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-medium leading-tight">Password</span>
              <span className={`mt-0.5 block text-sm ${p.muted}`}>
                Change the password you use to sign in
              </span>
            </span>
            <ChevronDownIcon
              className={`h-5 w-5 transition-transform duration-200 ${p.muted} ${
                passwordOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            />
          </button>
          {passwordOpen && (
            <div id="password-panel" className="px-4 pb-5 pt-1 sm:ps-[4.25rem]">
              <ChangePasswordForm />
            </div>
          )}
        </div>
      </SettingGroup>
    </>
  );
}

const KeyIconFor = () => {
  const Icon = setting('password').icon;
  return <Icon className="h-5 w-5" aria-hidden="true" />;
};

function ToggleRows({ ids, values, onToggle, highlight, busy = {} }) {
  return ids.map((id) => {
    const { icon, title, description } = setting(id);
    return (
      <SettingRow
        key={id}
        id={id}
        icon={icon}
        title={title}
        description={description}
        highlighted={highlight === id}
      >
        <Toggle
          label={title}
          checked={Boolean(values[id])}
          disabled={Boolean(busy[id])}
          onChange={(next) => onToggle(id, next)}
        />
      </SettingRow>
    );
  });
}

function SoundPage({ highlight, values, onToggle }) {
  const p = usePalette();
  const { user, refreshUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const startupSound = user?.preferences?.sound?.startupSound === true;

  // Saved per user, so it follows the account to other devices.
  const saveStartupSound = async (enabled) => {
    setSaving(true);
    setError('');
    try {
      // Send only the sound key: the preferences API merges per top-level
      // key, and spreading a stale AuthContext snapshot would overwrite
      // newer keys saved by other writers (#127).
      const preferences = {
        sound: { ...user?.preferences?.sound, startupSound: enabled },
      };
      const res = await fetch('/api/users/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ preferences }),
      });
      if (!res.ok) {
        throw new Error('Failed to save the startup sound preference.');
      }
      await refreshUser();
    } catch (err) {
      console.error(err);
      setError("Couldn't save this setting. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <SettingGroup>
      <ToggleRows
        ids={['startup-sound', 'notifications']}
        values={{ ...values, 'startup-sound': startupSound }}
        busy={{ 'startup-sound': saving }}
        highlight={highlight}
        onToggle={(id, next) =>
          id === 'startup-sound' ? saveStartupSound(next) : onToggle(id, next)
        }
      />
      {error && (
        <p role="alert" className={`px-4 py-3 text-sm ${p.error}`}>
          {error}
        </p>
      )}
    </SettingGroup>
  );
}

function IntegrationsPage({ highlight }) {
  const p = usePalette();
  const [authStatus, setAuthStatus] = useState({
    connected: false,
    loading: true,
  });
  const [driveEmail, setDriveEmail] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/status');
        const status = await res.json();
        if (cancelled) return;
        setAuthStatus({ ...status, loading: false });
        if (status.connected) {
          const meRes = await fetch('/api/auth/google/me');
          if (meRes.ok && !cancelled) {
            setDriveEmail((await meRes.json()).email);
          }
        }
      } catch (error) {
        console.error('Failed to check auth status:', error);
        if (!cancelled) setAuthStatus({ connected: false, loading: false });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const disconnect = async () => {
    // gdrive_token is HttpOnly, so it can only be cleared server-side.
    try {
      await fetch('/api/auth/google/logout', { method: 'POST' });
    } catch (error) {
      console.error('Failed to disconnect Google Drive:', error);
    }
    setAuthStatus({ connected: false, loading: false });
    setDriveEmail('');
  };

  let control;
  if (authStatus.loading) {
    control = <span className={`text-sm italic ${p.muted}`}>Checking...</span>;
  } else if (authStatus.connected) {
    control = (
      <>
        <span className={`hidden text-sm sm:inline ${p.success}`}>
          {driveEmail || 'Connected'}
        </span>
        <button
          type="button"
          onClick={disconnect}
          className={`rounded-lg px-3 py-1.5 text-sm font-medium ${p.secondary} ${p.focus}`}
        >
          Disconnect
        </button>
      </>
    );
  } else {
    control = (
      <button
        type="button"
        onClick={() => {
          window.location.href = '/api/auth/google/login';
        }}
        className={`rounded-lg px-3 py-1.5 text-sm font-medium ${p.primary} ${p.focus}`}
      >
        Connect
      </button>
    );
  }

  return (
    <SettingGroup>
      <SettingRow
        id="google-drive"
        icon={() => <img src="/icons/gdrive.png" alt="" className="h-5 w-5" />}
        title="Google Drive"
        description={setting('google-drive').description}
        highlighted={highlight === 'google-drive'}
      >
        {control}
      </SettingRow>
    </SettingGroup>
  );
}

// How long the desktop waits before locking itself (#98). Minutes; 0 means
// never. The lock reads it in _app.js (LockProvider idleMinutes).
const LOCK_AFTER_OPTIONS = [
  { value: 5, label: '5 minutes' },
  { value: 10, label: '10 minutes' },
  { value: 15, label: '15 minutes' },
  { value: 30, label: '30 minutes' },
  { value: 0, label: 'Never' },
];

function LockAfterRow({ highlight }) {
  const p = usePalette();
  const { user, refreshUser } = useAuth();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const minutes = user?.preferences?.security?.lockAfterMinutes ?? 10;

  const save = async (next) => {
    setSaving(true);
    setError('');
    try {
      // Send only the security key: the preferences API merges per
      // top-level key (#127), so other settings are left alone.
      const preferences = {
        security: { ...user?.preferences?.security, lockAfterMinutes: next },
      };
      const res = await fetch('/api/users/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ preferences }),
      });
      if (!res.ok) {
        throw new Error('Failed to save the lock timeout preference.');
      }
      await refreshUser();
    } catch (err) {
      console.error(err);
      setError("Couldn't save this setting. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SettingRow
        id="lock-after"
        icon={setting('lock-after').icon}
        title="Lock after inactivity"
        description="Lock the screen when you've been away for a while"
        highlighted={highlight === 'lock-after'}
      >
        <select
          id="lock-after-select"
          aria-label="Lock after inactivity"
          value={String(minutes)}
          disabled={saving}
          onChange={(event) => save(Number(event.target.value))}
          className={`rounded-lg border px-3 py-1.5 text-sm outline-none ${p.input}`}
        >
          {LOCK_AFTER_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </SettingRow>
      {error && (
        <p role="alert" className={`px-4 pb-3 text-sm ${p.error}`}>
          {error}
        </p>
      )}
    </>
  );
}

function PrivacyPage({ highlight, values, onToggle, go }) {
  return (
    <>
      <SettingGroup title="Data">
        <ToggleRows
          ids={['analytics', 'error-reporting']}
          values={values}
          onToggle={onToggle}
          highlight={highlight}
        />
      </SettingGroup>
      <SettingGroup title="Security">
        <LockAfterRow highlight={highlight} />
        <SettingRow
          icon={setting('password').icon}
          title="Password"
          description="Change the password you use to sign in"
          onClick={() => go('accounts', 'password')}
        />
      </SettingGroup>
    </>
  );
}

function SearchResults({ query, go }) {
  const p = usePalette();
  const results = searchSettings(query);
  if (!results.length) {
    return (
      <div className={`rounded-xl p-8 text-center ${p.card}`}>
        <MagnifyingGlassIcon
          className={`mx-auto mb-3 h-8 w-8 ${p.muted}`}
          aria-hidden="true"
        />
        <p className="font-medium">No settings match “{query}”</p>
        <p className={`mt-1 text-sm ${p.muted}`}>
          Try a different word, like “theme”, “password” or “sound”.
        </p>
      </div>
    );
  }
  return (
    <SettingGroup>
      {results.map((result) => (
        <SettingRow
          key={result.id}
          icon={result.icon}
          title={result.title}
          description={`${categoryById(result.category).label} · ${result.description}`}
          onClick={() => go(result.category, result.id)}
        />
      ))}
    </SettingGroup>
  );
}

/* ---------------------------------------------------------------- shell */

function KeyboardShortcutsGroup({ highlight, launcherShortcut }) {
  const p = usePalette();
  const { t } = useI18n();
  const shortcutsInfo = setting('keyboard-shortcuts');

  return (
    <SettingGroup title={t('settings.keyboardShortcuts')}>
      <SettingRow
        id="keyboard-shortcuts"
        icon={shortcutsInfo.icon}
        title={t('settings.keyboardShortcuts')}
        description={t('settings.keyboardShortcutsDescription')}
        highlighted={highlight === 'keyboard-shortcuts'}
      />
      {WINDOW_SHORTCUTS.map(({ id, combos }) => {
        const displayCombos =
          id === 'launcher' ? [launcherShortcut || DEFAULT_SHORTCUT] : combos;
        return (
          <div
            key={id}
            className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm"
          >
            <span className="min-w-0 flex-1 basis-40">
              {t(`settings.shortcutActions.${id}`)}
            </span>
            <div className="flex max-w-full flex-wrap items-center justify-end gap-1.5">
              {displayCombos.map((combo, index) => (
                <span key={combo} className="inline-flex items-center gap-1.5">
                  {index > 0 && (
                    <span aria-hidden="true" className={`text-xs ${p.muted}`}>
                      /
                    </span>
                  )}
                  <kbd
                    className={`max-w-full break-words rounded-md px-2 py-1 font-mono text-xs ${p.secondary}`}
                  >
                    {combo}
                  </kbd>
                </span>
              ))}
            </div>
          </div>
        );
      })}
    </SettingGroup>
  );
}

export default function SettingsApp() {
  const p = usePalette();
  const { user } = useAuth();
  const { reduceMotion, changeReduceMotion } = useSettings() || {};
  const rootRef = useRef(null);
  const contentRef = useRef(null);
  const navRef = useRef(null);
  const width = useContainerWidth(rootRef);
  const compact = width < COMPACT_WIDTH;

  const [active, setActive] = useState('home');
  const [highlight, setHighlight] = useState(null);
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  // Local, per-session switches (not saved to the account yet).
  const [values, setValues] = useState({
    notifications: true,
    'auto-save': false,
    'window-animations': true,
    transparency: true,
    'hardware-acceleration': true,
    'reduce-motion': false,
    analytics: false,
    'error-reporting': true,
  });
  const onToggle = (id, next) => {
    setValues((prev) => ({ ...prev, [id]: next }));
    if (id === 'reduce-motion' && changeReduceMotion) {
      changeReduceMotion(next);
    }
  };
  const effectiveValues =
    typeof reduceMotion === 'boolean'
      ? { ...values, 'reduce-motion': reduceMotion }
      : values;

  const go = (category, settingId = null) => {
    setActive(category);
    setHighlight(settingId);
    setQuery('');
    setSearchOpen(false);
    contentRef.current?.scrollTo?.({ top: 0 });
  };

  // Bring a highlighted setting into view, then let the highlight fade.
  useEffect(() => {
    if (!highlight) return undefined;
    const element = document.getElementById(`setting-${highlight}`);
    element?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    const timer = setTimeout(() => setHighlight(null), 2000);
    return () => clearTimeout(timer);
  }, [highlight, active]);

  // Keep the active category visible when the sidebar has to scroll.
  useEffect(() => {
    navRef.current
      ?.querySelector('[aria-current="page"]')
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [active, compact]);

  const searching = query.trim().length > 0;
  const category = categoryById(active);

  const pageProps = { highlight, values: effectiveValues, onToggle, go };
  const pages = {
    home: <HomePage go={go} />,
    personalization: <PersonalizationPage {...pageProps} />,
    accounts: <AccountsPage {...pageProps} />,
    sound: <SoundPage {...pageProps} />,
    system: (
      <>
        <SettingGroup>
          <ToggleRows
            ids={[
              'auto-save',
              'window-animations',
              'transparency',
              'hardware-acceleration',
              'reduce-motion',
            ]}
            {...pageProps}
          />
        </SettingGroup>
        <KeyboardShortcutsGroup
          highlight={highlight}
          launcherShortcut={user?.preferences?.launcher?.shortcut}
        />
      </>
    ),
    integrations: <IntegrationsPage {...pageProps} />,
    privacy: <PrivacyPage {...pageProps} />,
  };

  const searchBox = (
    <div className="relative">
      <MagnifyingGlassIcon
        className={`pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 ${p.muted}`}
        aria-hidden="true"
      />
      <input
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="Find a setting"
        aria-label="Find a setting"
        autoFocus={compact && searchOpen}
        className={`settings-search w-full rounded-lg border py-2 ps-9 pe-8 text-sm outline-none ${p.input}`}
      />
      {query && (
        <button
          type="button"
          onClick={() => setQuery('')}
          aria-label="Clear search"
          className={`absolute end-2 top-1/2 -translate-y-1/2 rounded p-0.5 ${p.muted} ${p.focus}`}
        >
          <XMarkIcon className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );

  return (
    <div ref={rootRef} className={`flex h-full min-h-0 ${p.root}`}>
      <nav
        ref={navRef}
        aria-label="Settings categories"
        className={`settings-nav flex shrink-0 flex-col gap-1 overflow-y-auto overflow-x-hidden p-3 ${p.sidebar} ${
          compact ? 'w-16 items-center' : 'w-64'
        }`}
      >
        <button
          type="button"
          onClick={() => go('accounts')}
          title={compact ? 'Your account' : undefined}
          className={`mb-3 flex items-center gap-3 rounded-xl p-2 text-start ${p.cardHover} ${p.focus}`}
        >
          <Avatar user={user} size={compact ? 'sm' : 'md'} />
          {!compact && (
            <span className="min-w-0">
              <span className="block truncate font-semibold">
                {user?.displayName || user?.username || 'Guest'}
              </span>
              <span className={`block truncate text-xs ${p.muted}`}>
                {user?.email || 'Local account'}
              </span>
            </span>
          )}
        </button>

        {compact ? (
          <button
            type="button"
            onClick={() => setSearchOpen((open) => !open)}
            aria-label="Find a setting"
            aria-expanded={searchOpen}
            className={`mb-2 rounded-lg p-2.5 ${p.navIdle} ${p.focus}`}
          >
            <MagnifyingGlassIcon className="h-5 w-5" aria-hidden="true" />
          </button>
        ) : (
          <div className="mb-3">{searchBox}</div>
        )}

        {CATEGORIES.map(({ id, label, icon: Icon }) => {
          const current = !searching && active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => go(id)}
              aria-current={current ? 'page' : undefined}
              title={compact ? label : undefined}
              className={`relative flex items-center gap-3 rounded-lg text-sm transition-colors ${
                compact ? 'justify-center p-2.5' : 'px-3 py-2'
              } ${current ? p.navActive : p.navIdle} ${p.focus}`}
            >
              {current && (
                <span
                  aria-hidden="true"
                  className={`absolute start-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full ${p.navBar}`}
                />
              )}
              <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
              {compact ? (
                <span className="sr-only">{label}</span>
              ) : (
                <span className="truncate">{label}</span>
              )}
            </button>
          );
        })}
      </nav>

      <main
        ref={contentRef}
        className="min-w-0 flex-1 overflow-y-auto force-scrollbar"
      >
        <div className="mx-auto max-w-3xl px-6 py-6 sm:px-8">
          {compact && searchOpen && <div className="mb-5">{searchBox}</div>}
          <div key={searching ? 'search' : active} className="settings-page-in">
            {searching ? (
              <>
                <PageHeader
                  title="Search results"
                  description={`Settings matching “${query.trim()}”`}
                />
                <SearchResults query={query} go={go} />
              </>
            ) : (
              <>
                {active !== 'home' && (
                  <PageHeader
                    title={category.label}
                    description={category.description}
                  />
                )}
                {pages[active]}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

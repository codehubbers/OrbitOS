// Spotlight-style launcher (#96): Ctrl+Space (Cmd+Space on a Mac when the
// OS lets it through), type, Enter. Results come from the providers in
// LauncherRegistry; this component only collects, ranks and runs them.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useLock } from '@/context/LockContext';
import { useSettings } from '@/context/SettingsContext';
import { useTheme } from '@/context/ThemeContext';
import AppRegistry from '@/system/services/AppRegistry';
import LauncherRegistry from '@/system/launcher';
import {
  DEFAULT_SHORTCUT,
  isEditableTarget,
  matchesShortcut,
  providerWants,
  pushRecent,
  rankResults,
  readRecents,
} from '@/system/launcher/search';

const LISTBOX_ID = 'launcher-results';
export const TOGGLE_LAUNCHER_EVENT = 'orbitos:toggle-launcher';

export default function Launcher({ disabled = false }) {
  const { state, dispatch } = useApp();
  const openApps = state?.openApps;
  const windowGroups = state?.windowGroups;
  const { user, logout } = useAuth() || {};
  const { t } = useI18n();
  const lockContext = useLock() || {};
  const { wallpaper, changeWallpaper, availableWallpapers } =
    useSettings() || {};
  const { theme, currentTheme, switchTheme, themes } = useTheme();

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [groups, setGroups] = useState({}); // providerId -> items
  const [active, setActive] = useState(0);
  const inputRef = useRef(null);
  const restoreFocus = useRef(null);

  const userId = user?._id || user?.id || null;
  const shortcut = user?.preferences?.launcher?.shortcut || DEFAULT_SHORTCUT;

  // Only translate our own keys: a file called "settings.title" stays text.
  const translate = useCallback(
    (s, vars) =>
      typeof s === 'string' && s.startsWith('launcher.') ? t(s, vars) : s,
    [t],
  );

  // What actions need. Kept in a ref (refreshed every render) so context
  // values that change identity often can't re-trigger searches.
  const ctxRef = useRef(null);
  ctxRef.current = {
    dispatch,
    openApps: openApps || [],
    windowGroups: windowGroups || [],
    apps: AppRegistry.getAllApps(),
    signedIn: Boolean(userId),
    currentTheme,
    switchTheme,
    themes,
    wallpaper,
    availableWallpapers,
    changeWallpaper,
    lock: lockContext.lock,
    logout,
  };

  const close = useCallback(() => {
    setOpen(false);
    setQuery('');
    setGroups({});
    setActive(0);
    restoreFocus.current?.focus?.();
  }, []);

  // The global shortcut. Ignored while typing in a text field (so Notes and
  // other inputs keep Ctrl+Space), except in the launcher's own input.
  useEffect(() => {
    const onKeyDown = (event) => {
      if (!matchesShortcut(event, shortcut)) return;
      const ownInput = event.target === inputRef.current;
      if (!ownInput && isEditableTarget(event.target)) return;
      event.preventDefault();
      if (open) close();
      else if (!disabled) {
        restoreFocus.current = document.activeElement;
        setOpen(true);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [shortcut, open, disabled, close]);

  useEffect(() => {
    const onToggle = () => {
      if (disabled) return;
      if (open) close();
      else {
        restoreFocus.current = document.activeElement;
        setOpen(true);
      }
    };
    window.addEventListener(TOGGLE_LAUNCHER_EVENT, onToggle);
    return () => window.removeEventListener(TOGGLE_LAUNCHER_EVENT, onToggle);
  }, [open, disabled, close]);

  useEffect(() => {
    if (disabled && open) close();
  }, [disabled, open, close]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Ask every provider. Sync results land right away; async providers are
  // debounced and aborted when the query changes.
  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    const timers = [];
    const q = query;
    const set = (id, items) =>
      setGroups((prev) => ({ ...prev, [id]: items || [] }));

    for (const provider of LauncherRegistry.getAll()) {
      if (!q.trim() || !providerWants(provider, q)) {
        set(provider.id, []);
        continue;
      }
      const runSearch = () => {
        let out;
        try {
          out = provider.search(q, {
            ...ctxRef.current,
            signal: controller.signal,
          });
        } catch {
          return set(provider.id, []);
        }
        if (Array.isArray(out)) return set(provider.id, out);
        Promise.resolve(out)
          .then((items) => {
            if (!controller.signal.aborted) set(provider.id, items);
          })
          .catch(() => {
            if (!controller.signal.aborted) set(provider.id, []);
          });
        return undefined;
      };
      if (provider.debounceMs) {
        timers.push(setTimeout(runSearch, provider.debounceMs));
      } else runSearch();
    }
    return () => {
      controller.abort();
      timers.forEach(clearTimeout);
    };
  }, [open, query, userId, openApps, windowGroups]);

  const results = useMemo(() => {
    if (!open) return [];
    if (!query.trim()) {
      // Empty query: recent items, rebuilt by their providers.
      return readRecents(window.localStorage, userId)
        .map((saved) => {
          const provider = LauncherRegistry.get(saved.providerId);
          const item = provider?.restore?.(saved, ctxRef.current);
          return item ? { provider, item } : null;
        })
        .filter(Boolean)
        .map(({ provider, item }) => ({
          ...item,
          title: translate(item.title, item.titleVars),
          subtitle: translate(item.subtitle),
          providerId: provider.id,
          key: `${provider.id}:${item.id}`,
        }));
    }
    const list = LauncherRegistry.getAll().map((provider) => ({
      provider,
      items: groups[provider.id] || [],
    }));
    return rankResults(list, query, translate);
  }, [open, query, groups, translate, userId, openApps, windowGroups]);

  useEffect(() => setActive(0), [query]);

  const runItem = async (item) => {
    if (!item) return;
    pushRecent(window.localStorage, userId, item);
    close();
    try {
      await item.run(ctxRef.current);
    } catch (error) {
      console.error('Launcher action failed:', error);
    }
  };

  const onInputKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      close();
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActive((i) => (results.length ? (i + 1) % results.length : 0));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActive((i) =>
        results.length ? (i - 1 + results.length) % results.length : 0,
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      runItem(results[active]);
    }
  };

  if (!open) return null;

  const activeItem = results[active];
  const app = theme.app || {};

  return (
    <div
      className="fixed inset-0 z-[70] flex items-start justify-center pt-[18vh] px-4 bg-black/30"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('launcher.title')}
        className={`w-full max-w-xl rounded-xl shadow-2xl overflow-hidden border ${theme.window.bg} ${theme.window.border}`}
      >
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-expanded={results.length > 0}
          aria-controls={LISTBOX_ID}
          aria-activedescendant={
            activeItem ? `launcher-${activeItem.key}` : undefined
          }
          aria-autocomplete="list"
          autoComplete="off"
          spellCheck={false}
          placeholder={t('launcher.placeholder')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onInputKeyDown}
          className={`w-full px-5 py-4 text-lg bg-transparent outline-none border-b ${theme.window.border} ${theme.window.text}`}
        />
        <ul
          id={LISTBOX_ID}
          role="listbox"
          aria-label={t('launcher.results')}
          className="max-h-[50vh] overflow-y-auto py-1"
        >
          {results.map((item, i) => (
            <li
              key={item.key}
              id={`launcher-${item.key}`}
              role="option"
              aria-selected={i === active}
              className={`flex items-center gap-3 px-4 py-2 cursor-pointer ${
                i === active ? 'bg-blue-500 text-white' : theme.window.text
              }`}
              onMouseMove={() => i !== active && setActive(i)}
              onClick={() => runItem(item)}
            >
              <span className="w-7 h-7 flex items-center justify-center text-xl shrink-0">
                {typeof item.icon === 'string' && item.icon.startsWith('/') ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={item.icon} alt="" className="w-7 h-7" />
                ) : (
                  item.icon
                )}
              </span>
              <span className="flex-1 truncate">{item.title}</span>
              {item.subtitle && (
                <span
                  className={`text-xs shrink-0 ${
                    i === active
                      ? 'text-white/80'
                      : app.text_subtle || 'opacity-60'
                  }`}
                >
                  {item.subtitle}
                </span>
              )}
            </li>
          ))}
          {results.length === 0 && (
            <li
              className={`px-4 py-3 text-sm ${app.text_subtle || 'opacity-60'}`}
            >
              {query.trim() ? t('launcher.noResults') : t('launcher.hint')}
            </li>
          )}
        </ul>
      </div>
    </div>
  );
}

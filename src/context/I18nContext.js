// src/context/I18nContext.js
//
// React wiring for the i18n core in src/lib/i18n.js (#100).
//
// Language resolution order once auth state is known:
//   1. pending device-only override (a choice whose account save failed)
//   2. user.preferences.language (signed in)
//   3. localStorage (survives reloads for signed-out visitors)
//   4. navigator.language
// Switching language updates the whole UI without a reload: the provider
// re-renders consumers, sets <html lang> and <html dir> (RTL-ready), stores
// the choice locally and, when signed in, persists it to user preferences.

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  DEFAULT_LOCALE,
  LOCALES,
  dirFor,
  localeFromNavigator,
  messagesFor,
  resolveLocale,
  translate,
} from '@/lib/i18n';
import en from '@/locales/en.json';

export const LANGUAGE_STORAGE_KEY = 'orbitos_language';
// A choice whose account save failed. Kept separate from the plain local
// copy so it can win over a stale user.preferences.language after a reload,
// and cleared once the account is back in sync.
export const PENDING_LANGUAGE_STORAGE_KEY = 'orbitos_language_pending';

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const { user, refreshUser } = useAuth();
  // Always start at the default so server and first client render agree;
  // the effect below swaps in the real language after mount.
  const [locale, setLocaleState] = useState(DEFAULT_LOCALE);

  useEffect(() => {
    const fromPrefs = user?.preferences?.language;
    // localStorage throws a SecurityError when site data is blocked; the
    // provider wraps the whole app, so an unguarded read would take down
    // the entire desktop, not just the language picker.
    let fromStorage = null;
    let pending = null;
    try {
      fromStorage = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      pending = window.localStorage.getItem(PENDING_LANGUAGE_STORAGE_KEY);
    } catch {
      fromStorage = null;
      pending = null;
    }
    setLocaleState(
      resolveLocale(pending) ||
        resolveLocale(fromPrefs) ||
        resolveLocale(fromStorage) ||
        localeFromNavigator(window.navigator.language),
    );
  }, [user?.preferences?.language]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = dirFor(locale);
  }, [locale]);

  /**
   * Switches the UI language. Persists to localStorage right away and, when
   * signed in, to the user's preferences. Returns whether the server save
   * worked (always true when signed out); the local choice is kept either
   * way so the UI never appears broken over a network hiccup.
   */
  const setLocale = useCallback(
    async (next) => {
      const resolved = resolveLocale(next) || DEFAULT_LOCALE;
      setLocaleState(resolved);
      // Best effort only: blocked site data must not break the switch.
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, resolved);
      } catch {
        /* storage unavailable: the choice simply won't survive a reload */
      }
      if (!user) return true;
      try {
        const res = await fetch('/api/users/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          // #148's API merges per key, so send only the language: the
          // AuthContext snapshot can be stale for music and wallpaper.
          body: JSON.stringify({
            preferences: { language: resolved },
          }),
        });
        if (!res.ok) throw new Error('save failed');
        // Back in sync: the device-only override has served its purpose.
        try {
          window.localStorage.removeItem(PENDING_LANGUAGE_STORAGE_KEY);
        } catch {
          /* storage unavailable */
        }
        await refreshUser();
        return true;
      } catch {
        // The account keeps the old language. Remember the choice as a
        // device-only override so a reload does not silently revert it.
        try {
          window.localStorage.setItem(PENDING_LANGUAGE_STORAGE_KEY, resolved);
        } catch {
          /* storage unavailable */
        }
        return false;
      }
    },
    [user, refreshUser],
  );

  const t = useCallback(
    (key, vars) => translate(messagesFor(locale), en, key, vars),
    [locale],
  );

  const value = useMemo(
    () => ({
      locale,
      dir: dirFor(locale),
      locales: LOCALES.map(({ id, name, dir }) => ({ id, name, dir })),
      setLocale,
      t,
    }),
    [locale, setLocale, t],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used within an I18nProvider');
  }
  return ctx;
}

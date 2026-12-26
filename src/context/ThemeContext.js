import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import ThemeRegistry from '@/themes/ThemeRegistry';

export const THEME_STORAGE_KEY = 'orbitos_theme';

const DARK_THEMES = new Set([
  'dark',
  'high-contrast',
  'nord',
  'solarized',
  'dracula',
]);

const ThemeContext = createContext(null);

function readStoredTheme() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored && ThemeRegistry.hasTheme(stored) ? stored : null;
  } catch {
    return null;
  }
}

function writeStoredTheme(themeId) {
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    /* storage unavailable: choice simply won't survive a reload */
  }
}

function preferredSystemTheme() {
  try {
    if (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches
    ) {
      return 'dark';
    }
  } catch {
    /* ignore matchMedia errors */
  }
  return null;
}

export function ThemeProvider({ children }) {
  const [currentTheme, setCurrentTheme] = useState(
    () => ThemeRegistry.getCurrentTheme()?.id || ThemeRegistry.defaultThemeId,
  );
  // Optional callback registered by ThemeSync inside AuthProvider so
  // ThemeProvider stays usable standalone without AuthContext.
  const persistRef = useRef(null);

  const applyTheme = useCallback((themeId) => {
    const didSwitch = ThemeRegistry.setTheme(themeId);
    if (!didSwitch) return false;
    setCurrentTheme(themeId);
    return true;
  }, []);

  // Restore saved or OS-preferred theme after mount to avoid hydration mismatches.
  useEffect(() => {
    const initial =
      readStoredTheme() ||
      preferredSystemTheme() ||
      ThemeRegistry.getCurrentTheme()?.id ||
      ThemeRegistry.defaultThemeId;
    if (initial && ThemeRegistry.hasTheme(initial)) {
      ThemeRegistry.setTheme(initial);
      setCurrentTheme(initial);
    }
  }, []);

  // Keep <html> attributes in sync for CSS selectors and assistive tools.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.theme = currentTheme;
    document.documentElement.classList.toggle(
      'dark',
      DARK_THEMES.has(currentTheme),
    );
  }, [currentTheme]);

  /**
   * Switch the registry first, then update React state only on success.
   * Returning a boolean lets callers handle invalid theme IDs gracefully.
   */
  const switchTheme = useCallback(
    (themeId) => {
      if (!applyTheme(themeId)) {
        return false;
      }
      writeStoredTheme(themeId);
      persistRef.current?.(themeId);
      return true;
    },
    [applyTheme],
  );

  const registerThemePersister = useCallback((fn) => {
    persistRef.current = typeof fn === 'function' ? fn : null;
  }, []);

  const theme = ThemeRegistry.getTheme(currentTheme);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        currentTheme,
        switchTheme,
        applyTheme,
        registerThemePersister,
        themes: ThemeRegistry.getAllThemes(),
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);

  if (!context) {
    throw new Error('useTheme must be used within ThemeProvider');
  }

  return context;
}

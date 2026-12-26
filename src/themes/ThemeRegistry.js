import { lightTheme } from './lightTheme';
import { darkTheme } from './darkTheme';
import { highContrastTheme } from './highContrastTheme';

import { nordTheme } from './nordTheme';
import { solarizedTheme } from './solarizedTheme';
import { draculaTheme } from './draculaTheme';

class ThemeRegistry {
  constructor() {
    this.themes = new Map();
    this.defaultThemeId = 'light';
    this.currentThemeId = this.defaultThemeId;

    this.register(lightTheme);
    this.register(darkTheme);
    this.register(highContrastTheme);
    this.register(nordTheme);
    this.register(solarizedTheme);
    this.register(draculaTheme);

    this.injectCSS();
  }

  /**
   * Register a theme only when it has a valid, unique ID and a usable name.
   *
   * @param {object} theme
   * @returns {boolean} Whether the theme was registered.
   */
  register(theme) {
    const isObject =
      theme !== null && typeof theme === 'object' && !Array.isArray(theme);
    const hasValidId =
      isObject &&
      typeof theme.id === 'string' &&
      theme.id.length > 0 &&
      theme.id.trim() === theme.id;
    const hasValidName =
      isObject &&
      typeof theme.name === 'string' &&
      theme.name.trim().length > 0;

    if (!hasValidId || !hasValidName) {
      console.warn('Attempted to register an invalid theme.', theme);
      return false;
    }

    if (this.themes.has(theme.id)) {
      console.warn(`Theme "${theme.id}" is already registered.`);
      return false;
    }

    this.themes.set(theme.id, theme);
    return true;
  }

  /**
   * Inject shared animation and authentication styles once per document.
   */
  injectCSS() {
    if (
      typeof document === 'undefined' ||
      document.getElementById('orbitos-theme-registry-styles')
    ) {
      return;
    }

    const style = document.createElement('style');
    style.id = 'orbitos-theme-registry-styles';
    style.textContent = `
      @keyframes slideInFromRight {
        from {
          transform: translateX(100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }

      @keyframes slideOutToRight {
        from {
          transform: translateX(0);
          opacity: 1;
        }
        to {
          transform: translateX(100%);
          opacity: 0;
        }
      }

      @keyframes slideInFromLeft {
        from {
          transform: translateX(-100%);
          opacity: 0;
        }
        to {
          transform: translateX(0);
          opacity: 1;
        }
      }

      @keyframes slideOutToLeft {
        from {
          transform: translateX(0);
          opacity: 1;
        }
        to {
          transform: translateX(-100%);
          opacity: 0;
        }
      }

      .orbitos-toast-enter {
        animation: slideInFromRight 0.5s ease-out;
      }

      .orbitos-toast-exit {
        animation: slideOutToRight 0.3s ease-in;
      }

      [dir='rtl'] .orbitos-toast-enter {
        animation: slideInFromLeft 0.5s ease-out;
      }

      [dir='rtl'] .orbitos-toast-exit {
        animation: slideOutToLeft 0.3s ease-in;
      }

      .orbitos-toast-progress {
        background: linear-gradient(
          90deg,
          rgba(59, 130, 246, 0.5) var(--toast-progress, 0%),
          transparent var(--toast-progress, 0%)
        );
      }

      [dir='rtl'] .orbitos-toast-progress {
        background: linear-gradient(
          270deg,
          rgba(59, 130, 246, 0.5) var(--toast-progress, 0%),
          transparent var(--toast-progress, 0%)
        );
      }

      @keyframes shrinkProgress {
        from {
          width: 100%;
        }
        to {
          width: 0%;
        }
      }

      .password-strength-weak {
        background: linear-gradient(90deg, #ef4444 0%, #f87171 100%);
      }

      .password-strength-medium {
        background: linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%);
      }

      .password-strength-strong {
        background: linear-gradient(90deg, #10b981 0%, #34d399 100%);
      }
    `;

    document.head.appendChild(style);
  }

  /** @returns {Array<object>} All registered themes. */
  getAllThemes() {
    return Array.from(this.themes.values());
  }

  /**
   * Retrieve a theme by ID, falling back to the default theme for unknown IDs.
   *
   * @param {string} themeId
   * @returns {object|undefined}
   */
  getTheme(themeId) {
    return this.themes.get(themeId) || this.themes.get(this.defaultThemeId);
  }

  /** @param {string} themeId @returns {boolean} */
  hasTheme(themeId) {
    return this.themes.has(themeId);
  }

  /** @returns {object|undefined} */
  getCurrentTheme() {
    return this.getTheme(this.currentThemeId);
  }

  /**
   * Set the active theme. Invalid IDs never mutate the active theme.
   *
   * @param {string} themeId
   * @returns {boolean} Whether the requested theme was activated.
   */
  setTheme(themeId) {
    if (typeof themeId !== 'string' || !this.hasTheme(themeId)) {
      return false;
    }

    this.currentThemeId = themeId;
    return true;
  }
}

const instance = new ThemeRegistry();

export default instance;

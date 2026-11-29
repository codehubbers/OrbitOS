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

    // Register built-in themes.
    this.register(lightTheme);
    this.register(darkTheme);
    this.register(highContrastTheme);

    // Register additional color themes.
    this.register(nordTheme);
    this.register(solarizedTheme);
    this.register(draculaTheme);

    this.injectCSS();
  }

  /**
   * Register a theme after validating its identifier.
   *
   * @param {object} theme
   * @returns {boolean}
   */
  register(theme) {
    if (
      !theme ||
      typeof theme !== 'object' ||
      typeof theme.id !== 'string' ||
      !theme.id.trim()
    ) {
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
   * Inject global animation and authentication styles.
   * Avoid injecting duplicate style elements.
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

      @keyframes shrinkProgress {
        from {
          width: 100%;
        }
        to {
          width: 0%;
        }
      }

      .auth-form {
        backdrop-filter: blur(20px);
        background: rgba(0, 0, 0, 0.3);
      }

      .auth-input:focus {
        box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.5);
      }

      .password-strength-weak {
        background: linear-gradient(
          90deg,
          #ef4444 0%,
          #f87171 100%
        );
      }

      .password-strength-medium {
        background: linear-gradient(
          90deg,
          #f59e0b 0%,
          #fbbf24 100%
        );
      }

      .password-strength-strong {
        background: linear-gradient(
          90deg,
          #10b981 0%,
          #34d399 100%
        );
      }
    `;

    document.head.appendChild(style);
  }

  /**
   * Return all registered themes.
   *
   * @returns {Array<object>}
   */
  getAllThemes() {
    return Array.from(this.themes.values());
  }

  /**
   * Retrieve a theme by ID.
   * Falls back to the default theme for unknown IDs.
   *
   * @param {string} themeId
   * @returns {object|undefined}
   */
  getTheme(themeId) {
    return this.themes.get(themeId) || this.themes.get(this.defaultThemeId);
  }

  /**
   * Check whether a theme is registered.
   *
   * @param {string} themeId
   * @returns {boolean}
   */
  hasTheme(themeId) {
    return this.themes.has(themeId);
  }

  /**
   * Return the currently active theme.
   *
   * @returns {object|undefined}
   */
  getCurrentTheme() {
    return this.getTheme(this.currentThemeId);
  }

  /**
   * Set the active theme.
   *
   * @param {string} themeId
   * @returns {boolean}
   */
  setTheme(themeId) {
    if (!this.hasTheme(themeId)) {
      return false;
    }

    this.currentThemeId = themeId;

    return true;
  }
}

const instance = new ThemeRegistry();

export default instance;

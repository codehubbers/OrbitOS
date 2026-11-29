import { createContext, useContext, useState } from 'react';
import ThemeRegistry from '@/themes/ThemeRegistry';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [currentTheme, setCurrentTheme] = useState(
    () => ThemeRegistry.getCurrentTheme()?.id || 'light',
  );

  /**
   * Switch the active theme after validating its ID.
   *
   * @param {string} themeId
   * @returns {boolean}
   */
  const switchTheme = (themeId) => {
    if (!ThemeRegistry.hasTheme(themeId)) {
      return false;
    }

    const updated = ThemeRegistry.setTheme(themeId);

    if (!updated) {
      return false;
    }

    setCurrentTheme(themeId);

    return true;
  };

  const theme = ThemeRegistry.getTheme(currentTheme);
  const themes = ThemeRegistry.getAllThemes();

  return (
    <ThemeContext.Provider
      value={{
        theme,
        currentTheme,
        switchTheme,
        themes,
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

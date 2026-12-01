import { createContext, useContext, useState } from 'react';
import ThemeRegistry from '@/themes/ThemeRegistry';

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const [currentTheme, setCurrentTheme] = useState(
    () => ThemeRegistry.getCurrentTheme()?.id || ThemeRegistry.defaultThemeId,
  );

  /**
   * Switch the registry first, then update React state only on success.
   * Returning a boolean lets callers handle invalid theme IDs gracefully.
   */
  const switchTheme = (themeId) => {
    const didSwitch = ThemeRegistry.setTheme(themeId);

    if (!didSwitch) {
      return false;
    }

    setCurrentTheme(themeId);
    return true;
  };

  const theme = ThemeRegistry.getTheme(currentTheme);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        currentTheme,
        switchTheme,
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

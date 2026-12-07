/**
 * Theme-specific presentation tokens for UI surfaces that sit outside the
 * shared theme configuration (for example, the authentication page and the
 * System Monitor).
 *
 * Keeping these values separate preserves the exact nested theme structure
 * used by ThemeRegistry's key-parity regression test.
 */
export const THEME_PRESENTATION = {
  light: {
    auth: {
      background: 'linear-gradient(135deg, #667eea 0%, #764ba2 100%)',
      swatch: 'linear-gradient(45deg, #f3f4f6 0%, #a78bfa 100%)',
      foreground: '#ffffff',
      mutedForeground: 'rgba(255, 255, 255, 0.82)',
      accent: '#bfdbfe',
      switcherBackground: 'rgba(255, 255, 255, 0.12)',
      switcherBorder: 'rgba(255, 255, 255, 0.22)',
      swatchBorder: '#ffffff',
      primaryButtonBackground: 'rgba(255, 255, 255, 0.12)',
      primaryButtonBorder: 'rgba(255, 255, 255, 0.28)',
      secondaryButtonBackground: 'rgba(37, 99, 235, 0.92)',
      secondaryButtonBorder: 'rgba(96, 165, 250, 0.5)',
      secondaryButtonForeground: '#ffffff',
    },
    monitor: {
      rowHover: 'hover:bg-gray-50',
      mutedText: 'text-gray-500',
    },
  },
  dark: {
    auth: {
      background: 'linear-gradient(135deg, #0c0c0c 0%, #1a1a1a 100%)',
      swatch: 'linear-gradient(45deg, #1f2937 0%, #111827 100%)',
      foreground: '#ffffff',
      mutedForeground: 'rgba(255, 255, 255, 0.78)',
      accent: '#93c5fd',
      switcherBackground: 'rgba(255, 255, 255, 0.1)',
      switcherBorder: 'rgba(255, 255, 255, 0.2)',
      swatchBorder: '#e5e7eb',
      primaryButtonBackground: 'rgba(255, 255, 255, 0.1)',
      primaryButtonBorder: 'rgba(255, 255, 255, 0.24)',
      secondaryButtonBackground: 'rgba(37, 99, 235, 0.9)',
      secondaryButtonBorder: 'rgba(59, 130, 246, 0.45)',
      secondaryButtonForeground: '#ffffff',
    },
    monitor: {
      rowHover: 'hover:bg-gray-600',
      mutedText: 'text-gray-300',
    },
  },
  highContrast: {
    auth: {
      background: 'linear-gradient(135deg, #000000 0%, #292929 100%)',
      swatch: 'linear-gradient(45deg, #000000 0%, #facc15 100%)',
      foreground: '#ffffff',
      mutedForeground: 'rgba(255, 255, 255, 0.9)',
      accent: '#facc15',
      switcherBackground: 'rgba(0, 0, 0, 0.72)',
      switcherBorder: 'rgba(255, 255, 255, 0.8)',
      swatchBorder: '#facc15',
      primaryButtonBackground: '#111111',
      primaryButtonBorder: '#ffffff',
      secondaryButtonBackground: '#facc15',
      secondaryButtonBorder: '#ffffff',
      secondaryButtonForeground: '#000000',
    },
    monitor: {
      rowHover: 'hover:bg-white/10',
      mutedText: 'text-gray-200',
    },
  },
  nord: {
    auth: {
      background: 'linear-gradient(135deg, #2e3440 0%, #5e81ac 100%)',
      swatch: 'linear-gradient(45deg, #2e3440 0%, #88c0d0 100%)',
      foreground: '#eceff4',
      mutedForeground: 'rgba(236, 239, 244, 0.82)',
      accent: '#88c0d0',
      switcherBackground: 'rgba(46, 52, 64, 0.62)',
      switcherBorder: 'rgba(216, 222, 233, 0.3)',
      swatchBorder: '#eceff4',
      primaryButtonBackground: 'rgba(46, 52, 64, 0.48)',
      primaryButtonBorder: 'rgba(216, 222, 233, 0.32)',
      secondaryButtonBackground: '#5e81ac',
      secondaryButtonBorder: '#81a1c1',
      secondaryButtonForeground: '#eceff4',
    },
    monitor: {
      rowHover: 'hover:bg-[#434c5e]',
      mutedText: 'text-[#d8dee9]',
    },
  },
  solarized: {
    auth: {
      background: 'linear-gradient(135deg, #fdf6e3 0%, #eee8d5 100%)',
      swatch: 'linear-gradient(45deg, #fdf6e3 0%, #268bd2 100%)',
      foreground: '#073642',
      mutedForeground: 'rgba(7, 54, 66, 0.82)',
      accent: '#268bd2',
      switcherBackground: 'rgba(7, 54, 66, 0.1)',
      switcherBorder: 'rgba(7, 54, 66, 0.22)',
      swatchBorder: '#073642',
      primaryButtonBackground: 'rgba(255, 255, 255, 0.52)',
      primaryButtonBorder: 'rgba(7, 54, 66, 0.2)',
      secondaryButtonBackground: '#268bd2',
      secondaryButtonBorder: '#1e78b8',
      secondaryButtonForeground: '#ffffff',
    },
    monitor: {
      rowHover: 'hover:bg-[#eee8d5]',
      mutedText: 'text-[#536a72]',
    },
  },
  dracula: {
    auth: {
      background: 'linear-gradient(135deg, #282a36 0%, #44475a 100%)',
      swatch: 'linear-gradient(45deg, #282a36 0%, #bd93f9 100%)',
      foreground: '#f8f8f2',
      mutedForeground: 'rgba(248, 248, 242, 0.82)',
      accent: '#bd93f9',
      switcherBackground: 'rgba(40, 42, 54, 0.66)',
      switcherBorder: 'rgba(248, 248, 242, 0.22)',
      swatchBorder: '#f8f8f2',
      primaryButtonBackground: 'rgba(40, 42, 54, 0.46)',
      primaryButtonBorder: 'rgba(248, 248, 242, 0.26)',
      secondaryButtonBackground: '#bd93f9',
      secondaryButtonBorder: '#a879e8',
      secondaryButtonForeground: '#282a36',
    },
    monitor: {
      rowHover: 'hover:bg-[#44475a]',
      mutedText: 'text-[#8b9acb]',
    },
  },
};

/**
 * Return presentation tokens for a registered theme.
 * Unknown IDs safely use the Light presentation, matching ThemeRegistry's
 * existing default-theme fallback behavior.
 */
export function getThemePresentation(themeId) {
  return THEME_PRESENTATION[themeId] || THEME_PRESENTATION.light;
}

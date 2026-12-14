/**
 * Theme-specific presentation tokens for UI surfaces that sit outside the
 * shared theme configuration (for example, the authentication page and the
 * System Monitor).
 *
 * Keeping these values separate preserves the exact nested theme structure
 * used by ThemeRegistry's key-parity regression test.
 *
 * `auth.form` carries every colour the sign-in and registration cards paint
 * with. Those two components used to hard-code a white-on-glass look, which
 * made them unreadable on light themes (#219), so each pairing here is held
 * to WCAG 2.2 AA by tests/themePresentation.test.js: 4.5:1 for text, 3:1 for
 * field and card boundaries and for the focus ring on both of its edges, and
 * the card is translucent over a theme gradient, so every pair is checked at
 * the worst point along that gradient instead of the midpoint the card happens
 * to sit on.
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
      form: {
        cardBackground: 'rgba(0, 0, 0, 0.3)',
        cardBorder: 'rgba(255, 255, 255, 0.58)',
        fieldBackground: 'rgba(0, 0, 0, 0.22)',
        fieldBorder: 'rgba(255, 255, 255, 0.55)',
        headingText: '#ffffff',
        labelText: '#ffffff',
        fieldText: '#ffffff',
        mutedText: 'rgba(255, 255, 255, 0.82)',
        placeholderText: 'rgba(255, 255, 255, 0.72)',
        linkText: '#bfdbfe',
        errorText: '#fecaca',
        warningText: '#fde68a',
        successText: '#86efac',
        submitBackground: '#9333ea',
        submitForeground: '#ffffff',
      },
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
      form: {
        cardBackground: 'rgba(255, 255, 255, 0.1)',
        cardBorder: 'rgba(255, 255, 255, 0.38)',
        fieldBackground: 'rgba(255, 255, 255, 0.07)',
        fieldBorder: 'rgba(255, 255, 255, 0.45)',
        headingText: '#ffffff',
        labelText: '#ffffff',
        fieldText: '#ffffff',
        mutedText: 'rgba(255, 255, 255, 0.78)',
        placeholderText: 'rgba(255, 255, 255, 0.68)',
        linkText: '#93c5fd',
        errorText: '#fca5a5',
        warningText: '#fbbf24',
        successText: '#4ade80',
        submitBackground: '#9333ea',
        submitForeground: '#ffffff',
      },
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
      form: {
        cardBackground: 'rgba(0, 0, 0, 0.72)',
        cardBorder: '#ffffff',
        fieldBackground: '#000000',
        fieldBorder: '#ffffff',
        headingText: '#ffffff',
        labelText: '#ffffff',
        fieldText: '#ffffff',
        mutedText: 'rgba(255, 255, 255, 0.9)',
        placeholderText: 'rgba(255, 255, 255, 0.9)',
        linkText: '#facc15',
        errorText: '#fecaca',
        warningText: '#fde68a',
        successText: '#86efac',
        submitBackground: '#facc15',
        submitForeground: '#000000',
      },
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
      form: {
        cardBackground: 'rgba(46, 52, 64, 0.75)',
        cardBorder: 'rgba(216, 222, 233, 0.62)',
        fieldBackground: 'rgba(59, 66, 82, 0.6)',
        fieldBorder: 'rgba(216, 222, 233, 0.6)',
        headingText: '#eceff4',
        labelText: '#eceff4',
        fieldText: '#eceff4',
        mutedText: 'rgba(236, 239, 244, 0.82)',
        placeholderText: 'rgba(216, 222, 233, 0.82)',
        linkText: '#88c0d0',
        errorText: '#fca5a5',
        warningText: '#ebcb8b',
        successText: '#a3be8c',
        submitBackground: '#46668f',
        submitForeground: '#eceff4',
      },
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
      form: {
        cardBackground: 'rgba(238, 232, 213, 0.72)',
        cardBorder: '#586e75',
        fieldBackground: '#fdf6e3',
        fieldBorder: '#586e75',
        headingText: '#073642',
        labelText: '#073642',
        fieldText: '#073642',
        mutedText: 'rgba(7, 54, 66, 0.82)',
        placeholderText: '#536a72',
        linkText: '#17679e',
        errorText: '#b91c1c',
        warningText: '#854d0e',
        successText: '#166534',
        submitBackground: '#1e78b8',
        submitForeground: '#ffffff',
      },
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
      form: {
        cardBackground: 'rgba(40, 42, 54, 0.46)',
        cardBorder: 'rgba(248, 248, 242, 0.42)',
        fieldBackground: 'rgba(68, 71, 90, 0.55)',
        fieldBorder: 'rgba(248, 248, 242, 0.45)',
        headingText: '#f8f8f2',
        labelText: '#f8f8f2',
        fieldText: '#f8f8f2',
        mutedText: 'rgba(248, 248, 242, 0.82)',
        placeholderText: 'rgba(248, 248, 242, 0.68)',
        linkText: '#bd93f9',
        errorText: '#ff9580',
        warningText: '#f1fa8c',
        successText: '#50fa7b',
        submitBackground: '#bd93f9',
        submitForeground: '#282a36',
      },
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

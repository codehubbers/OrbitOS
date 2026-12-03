import {
  getThemePresentation,
  THEME_PRESENTATION,
} from '../src/themes/themePresentation';

describe('theme presentation tokens', () => {
  const expectedThemeIds = [
    'light',
    'dark',
    'highContrast',
    'nord',
    'solarized',
    'dracula',
  ];

  test('provides distinct authentication backgrounds and swatches for every theme', () => {
    expectedThemeIds.forEach((themeId) => {
      const { auth } = getThemePresentation(themeId);

      expect(auth.background).toMatch(/^linear-gradient/);
      expect(auth.swatch).toMatch(/^linear-gradient/);
      expect(auth.foreground).toMatch(/^#/);
      expect(auth.accent).toMatch(/^#/);
    });

    const backgrounds = expectedThemeIds.map(
      (themeId) => THEME_PRESENTATION[themeId].auth.background,
    );
    const swatches = expectedThemeIds.map(
      (themeId) => THEME_PRESENTATION[themeId].auth.swatch,
    );

    expect(new Set(backgrounds).size).toBe(expectedThemeIds.length);
    expect(new Set(swatches).size).toBe(expectedThemeIds.length);
  });

  test('provides theme-appropriate monitor hover and muted text styles', () => {
    expectedThemeIds.forEach((themeId) => {
      const { monitor } = getThemePresentation(themeId);

      expect(monitor.rowHover).toContain('hover:');
      expect(monitor.mutedText).toContain('text-');
    });
  });

  test('uses the Light presentation as a safe fallback for unknown IDs', () => {
    expect(getThemePresentation('unknown-theme')).toBe(
      THEME_PRESENTATION.light,
    );
  });
});

import ThemeRegistry from '@/themes/ThemeRegistry';
import { lightTheme } from '@/themes/lightTheme';

function getThemeShape(value) {
  if (value === null || typeof value !== 'object') {
    return true;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, nestedValue]) => [
      key,
      getThemeShape(nestedValue),
    ]),
  );
}

describe('ThemeRegistry', () => {
  it('registers every built-in theme', () => {
    expect(ThemeRegistry.getAllThemes().map(({ id }) => id)).toEqual([
      'light',
      'dark',
      'highContrast',
      'nord',
      'solarized',
      'dracula',
    ]);
  });

  it('keeps every registered theme structurally aligned with lightTheme', () => {
    const lightThemeShape = getThemeShape(lightTheme);

    ThemeRegistry.getAllThemes().forEach((theme) => {
      expect(getThemeShape(theme)).toEqual(lightThemeShape);
    });
  });
});

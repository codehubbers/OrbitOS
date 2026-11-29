import ThemeRegistry from '../../src/themes/ThemeRegistry';
import { lightTheme } from '../../src/themes/lightTheme';

/**
 * Collect all object key paths recursively.
 * This checks both top-level and nested theme keys.
 */
const getKeyPaths = (value, parentPath = '') => {
  return Object.entries(value)
    .flatMap(([key, child]) => {
      const currentPath = parentPath ? `${parentPath}.${key}` : key;

      if (
        child !== null &&
        typeof child === 'object' &&
        !Array.isArray(child)
      ) {
        return [currentPath, ...getKeyPaths(child, currentPath)];
      }

      return [currentPath];
    })
    .sort();
};

/**
 * Verify every leaf contains a non-empty string.
 */
const expectValidThemeValues = (value, parentPath = 'theme') => {
  Object.entries(value).forEach(([key, child]) => {
    const currentPath = `${parentPath}.${key}`;

    if (child !== null && typeof child === 'object' && !Array.isArray(child)) {
      expectValidThemeValues(child, currentPath);
      return;
    }

    expect(typeof child).toBe('string');
    expect(child.trim()).not.toBe('');
  });
};

describe('ThemeRegistry', () => {
  const themes = ThemeRegistry.getAllThemes();

  const expectedThemeIds = [
    'light',
    'dark',
    'highContrast',
    'nord',
    'solarized',
    'dracula',
  ];

  describe('Theme registration', () => {
    test('registers all built-in and additional themes', () => {
      const registeredIds = themes.map((theme) => theme.id);

      expect(registeredIds).toEqual(expect.arrayContaining(expectedThemeIds));
    });

    test('every registered theme has a unique ID', () => {
      const registeredIds = themes.map((theme) => theme.id);

      expect(new Set(registeredIds).size).toBe(registeredIds.length);
    });

    test('all registered themes have valid IDs and names', () => {
      themes.forEach((theme) => {
        expect(typeof theme.id).toBe('string');
        expect(theme.id.trim()).not.toBe('');

        expect(typeof theme.name).toBe('string');
        expect(theme.name.trim()).not.toBe('');
      });
    });
  });

  describe('Theme structure', () => {
    test('all registered themes have exactly the same nested keys as lightTheme', () => {
      const expectedKeyPaths = getKeyPaths(lightTheme);

      themes.forEach((theme) => {
        expect(getKeyPaths(theme)).toEqual(expectedKeyPaths);
      });
    });

    test('all theme configuration values are non-empty strings', () => {
      themes.forEach((theme) => {
        expectValidThemeValues(theme);
      });
    });
  });

  describe('Theme retrieval', () => {
    test('returns the correct theme by ID', () => {
      expect(ThemeRegistry.getTheme('nord').id).toBe('nord');
      expect(ThemeRegistry.getTheme('solarized').id).toBe('solarized');
      expect(ThemeRegistry.getTheme('dracula').id).toBe('dracula');
    });

    test('falls back to the default theme for an unknown ID', () => {
      expect(ThemeRegistry.getTheme('unknown-theme')).toBe(lightTheme);
    });

    test('recognizes all newly registered themes', () => {
      expect(ThemeRegistry.hasTheme('nord')).toBe(true);
      expect(ThemeRegistry.hasTheme('solarized')).toBe(true);
      expect(ThemeRegistry.hasTheme('dracula')).toBe(true);
    });
  });
});

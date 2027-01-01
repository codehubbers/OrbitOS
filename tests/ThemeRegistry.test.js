import ThemeRegistry from '../src/themes/ThemeRegistry';
import { lightTheme } from '../src/themes/lightTheme';

/**
 * Collect every object key path recursively. This checks both top-level and
 * nested theme configuration structure.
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

/** Verify every theme configuration leaf contains a non-empty string. */
const expectValidThemeValues = (value, parentPath = 'theme') => {
  Object.entries(value).forEach(([key, child]) => {
    const currentPath = `${parentPath}.${key}`;

    if (child !== null && typeof child === 'object' && !Array.isArray(child)) {
      expectValidThemeValues(child, currentPath);
      return;
    }

    if (parentPath === 'theme' && key === 'isDark') {
      expect(typeof child).toBe('boolean');
      return;
    }

    expect(typeof child).toBe('string');
    expect(child.trim()).not.toBe('');
  });
};

describe('ThemeRegistry', () => {
  const expectedThemeIds = [
    'light',
    'dark',
    'highContrast',
    'nord',
    'solarized',
    'dracula',
  ];

  beforeEach(() => {
    ThemeRegistry.setTheme('light');
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    ThemeRegistry.setTheme('light');
    jest.restoreAllMocks();
  });

  describe('theme registration', () => {
    test('registers all built-in and additional themes in the expected order', () => {
      const registeredIds = ThemeRegistry.getAllThemes().map(
        (theme) => theme.id,
      );
      expect(registeredIds).toEqual(expectedThemeIds);
    });

    test('every registered theme has a unique ID', () => {
      const registeredIds = ThemeRegistry.getAllThemes().map(
        (theme) => theme.id,
      );
      expect(new Set(registeredIds).size).toBe(registeredIds.length);
    });

    test('all registered themes have valid IDs and names', () => {
      ThemeRegistry.getAllThemes().forEach((theme) => {
        expect(typeof theme.id).toBe('string');
        expect(theme.id.trim()).not.toBe('');
        expect(typeof theme.name).toBe('string');
        expect(theme.name.trim()).not.toBe('');
      });
    });

    test.each([
      null,
      undefined,
      [],
      {},
      { id: '' },
      { id: '   ', name: 'Whitespace ID' },
      { id: ' padded-id ', name: 'Padded ID' },
      { id: 42, name: 'Numeric ID' },
      { id: 'missing-name' },
      { id: 'blank-name', name: '   ' },
    ])('rejects invalid theme definitions: %p', (invalidTheme) => {
      expect(ThemeRegistry.register(invalidTheme)).toBe(false);
    });

    test('rejects duplicate theme IDs without replacing the existing theme', () => {
      const originalNordTheme = ThemeRegistry.getTheme('nord');
      const duplicateTheme = {
        ...originalNordTheme,
        name: 'A Different Nord Theme',
      };

      expect(ThemeRegistry.register(duplicateTheme)).toBe(false);
      expect(ThemeRegistry.getTheme('nord')).toBe(originalNordTheme);
      expect(ThemeRegistry.getTheme('nord').name).toBe('Nord');
    });
  });

  describe('theme structure', () => {
    test('all registered themes have exactly the same nested keys as lightTheme', () => {
      const expectedKeyPaths = getKeyPaths(lightTheme);

      ThemeRegistry.getAllThemes().forEach((theme) => {
        expect(getKeyPaths(theme)).toEqual(expectedKeyPaths);
      });
    });

    test('all theme configuration values are non-empty strings', () => {
      ThemeRegistry.getAllThemes().forEach((theme) => {
        expectValidThemeValues(theme);
      });
    });
  });

  describe('theme retrieval', () => {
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

  describe('theme activation', () => {
    test('activates a registered theme and returns true', () => {
      expect(ThemeRegistry.setTheme('nord')).toBe(true);
      expect(ThemeRegistry.getCurrentTheme().id).toBe('nord');
    });

    test('rejects unknown IDs and preserves the currently active theme', () => {
      ThemeRegistry.setTheme('dracula');

      expect(ThemeRegistry.setTheme('not-a-registered-theme')).toBe(false);
      expect(ThemeRegistry.getCurrentTheme().id).toBe('dracula');
    });

    test('rejects non-string IDs without changing the active theme', () => {
      ThemeRegistry.setTheme('solarized');

      expect(ThemeRegistry.setTheme(null)).toBe(false);
      expect(ThemeRegistry.setTheme(undefined)).toBe(false);
      expect(ThemeRegistry.getCurrentTheme().id).toBe('solarized');
    });
  });
});

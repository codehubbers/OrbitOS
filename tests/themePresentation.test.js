import {
  getThemePresentation,
  THEME_PRESENTATION,
} from '../src/themes/themePresentation';

const expectedThemeIds = [
  'light',
  'dark',
  'highContrast',
  'nord',
  'solarized',
  'dracula',
];

/** Parse `#rrggbb` into channel values. */
const toRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Composite a CSS colour over an opaque one, returning `#rrggbb`. */
function opaque(color, backdrop) {
  const rgba = color.match(/rgba?\(([^)]+)\)/);
  if (!rgba) return color;
  const parts = rgba[1].split(',').map(Number);
  const alpha = parts.length > 3 ? parts[3] : 1;
  const base = toRgb(backdrop);
  return (
    '#' +
    parts
      .slice(0, 3)
      .map((c, i) => Math.round(c * alpha + base[i] * (1 - alpha)))
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  );
}

/** Middle colour of a two-stop `linear-gradient`, where a card usually sits. */
const gradientMid = (gradient) => {
  const stops = gradient.match(/#[0-9a-f]{6}/gi);
  const [a, b] = stops.map(toRgb);
  return (
    '#' +
    a
      .map((c, i) => Math.round((c + b[i]) / 2))
      .map((c) => c.toString(16).padStart(2, '0'))
      .join('')
  );
};

const relativeLuminance = (rgb) => {
  const [r, g, b] = rgb.map((c) => {
    const srgb = c / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** WCAG 2.2 contrast ratio between two colours. */
function contrast(color, backdrop) {
  const [x, y] = [
    relativeLuminance(toRgb(opaque(color, backdrop))),
    relativeLuminance(toRgb(backdrop)),
  ].sort((a, b) => b - a);
  return (x + 0.05) / (y + 0.05);
}

describe('theme presentation tokens', () => {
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

describe('#219 authentication form colours', () => {
  const textPairs = [
    ['headingText', 'card', 4.5],
    ['labelText', 'card', 4.5],
    ['fieldText', 'field', 4.5],
    ['placeholderText', 'field', 4.5],
    ['mutedText', 'card', 4.5],
    ['linkText', 'card', 4.5],
    ['errorText', 'card', 4.5],
    // The failed-submit message is painted on a field, not on the card, so it
    // has to clear AA against both surfaces.
    ['errorText', 'field', 4.5],
    ['warningText', 'card', 4.5],
    ['successText', 'card', 4.5],
    ['submitForeground', 'submitBackground', 4.5],
  ];
  const boundaryPairs = [
    ['cardBorder', 'card', 3],
    ['fieldBorder', 'field', 3],
  ];

  test('every theme defines the same set of form tokens', () => {
    const expectedKeys = Object.keys(THEME_PRESENTATION.light.auth.form).sort();

    expectedThemeIds.forEach((themeId) => {
      expect(Object.keys(THEME_PRESENTATION[themeId].auth.form).sort()).toEqual(
        expectedKeys,
      );
    });
  });

  expectedThemeIds.forEach((themeId) => {
    describe(`${themeId} meets WCAG 2.2 AA on the auth card`, () => {
      const { auth } = THEME_PRESENTATION[themeId];
      const surfaces = {
        card: opaque(auth.form.cardBackground, gradientMid(auth.background)),
        field: opaque(
          auth.form.fieldBackground,
          opaque(auth.form.cardBackground, gradientMid(auth.background)),
        ),
        submitBackground: opaque(
          auth.form.submitBackground,
          opaque(auth.form.cardBackground, gradientMid(auth.background)),
        ),
      };

      [...textPairs, ...boundaryPairs].forEach(
        ([token, backdropToken, minimum]) => {
          const ratio = contrast(auth.form[token], surfaces[backdropToken]);

          it(`${token} reaches ${minimum}:1 (is ${ratio.toFixed(2)}:1)`, () => {
            expect(ratio).toBeGreaterThanOrEqual(minimum);
          });
        },
      );
    });
  });
});

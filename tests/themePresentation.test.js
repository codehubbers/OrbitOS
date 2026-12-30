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

/** Colour of a two-stop `linear-gradient` at `t` along its axis. */
const gradientAt = (gradient, t) => {
  const [a, b] = gradient.match(/#[0-9a-f]{6}/gi).map(toRgb);
  return (
    '#' +
    a
      .map((c, i) => Math.round(c + (b[i] - c) * t))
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
    // Both state colours have to survive the field surface as well: validation
    // copy renders inline, and the card is translucent over a gradient.
    ['successText', 'field', 4.5],
    ['submitForeground', 'submitBackground', 4.5],
  ];
  const boundaryPairs = [
    ['cardBorder', 'card', 3],
    // The unfocused field boundary. The focus ring reuses the same colour but
    // is painted over the card, so it is checked on its own below.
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

  // The card is translucent over a gradient, so a pair has to hold at every
  // point along it rather than only where the card usually sits.
  const samples = Array.from({ length: 21 }, (_, i) => i / 20);

  expectedThemeIds.forEach((themeId) => {
    describe(`${themeId} meets WCAG 2.2 AA on the auth card`, () => {
      const { auth } = THEME_PRESENTATION[themeId];

      const surfacesAt = (t) => {
        const card = opaque(
          auth.form.cardBackground,
          gradientAt(auth.background, t),
        );
        return {
          card,
          field: opaque(auth.form.fieldBackground, card),
          submitBackground: opaque(auth.form.submitBackground, card),
          // The ring is a box-shadow outside the field box, so its own pixels
          // land on the card rather than on the field.
          ring: opaque(auth.form.fieldBorder, card),
        };
      };

      [...textPairs, ...boundaryPairs].forEach(
        ([token, backdropToken, minimum]) => {
          const worst = Math.min(
            ...samples.map((t) =>
              contrast(auth.form[token], surfacesAt(t)[backdropToken]),
            ),
          );
          const mid = contrast(
            auth.form[token],
            surfacesAt(0.5)[backdropToken],
          );

          it(`${token} reaches ${minimum}:1 (worst ${worst.toFixed(
            2,
          )}, midpoint ${mid.toFixed(2)})`, () => {
            expect(worst).toBeGreaterThanOrEqual(minimum);
          });
        },
      );

      // Both edges of the ring are adjacent colours, so it is checked against
      // the field it surrounds and the card it sits on.
      ['field', 'card'].forEach((surface) => {
        const worst = Math.min(
          ...samples.map((t) => {
            const s = surfacesAt(t);
            return contrast(s.ring, s[surface]);
          }),
        );

        it(`focus ring reaches 3:1 against the ${surface} it touches (worst ${worst.toFixed(
          2,
        )})`, () => {
          expect(worst).toBeGreaterThanOrEqual(3);
        });
      });
    });
  });
});

describe('#316 storage bar colours', () => {
  const tableBackdrops = {
    light: '#ffffff',
    dark: '#000000',
    highContrast: '#000000',
    nord: '#3b4252',
    solarized: '#fdf6e3',
    dracula: '#282a36',
  };

  test('every theme defines the same set of storageBar tokens', () => {
    const expectedKeys = Object.keys(
      THEME_PRESENTATION.light.storageBar,
    ).sort();
    expectedThemeIds.forEach((themeId) => {
      expect(
        Object.keys(THEME_PRESENTATION[themeId].storageBar).sort(),
      ).toEqual(expectedKeys);
    });
  });

  expectedThemeIds.forEach((themeId) => {
    describe(`${themeId} meets WCAG 2.2 AA (3:1) for non-text boundaries`, () => {
      const { storageBar } = THEME_PRESENTATION[themeId];

      ['fillNormal', 'fillWarning', 'fillDanger'].forEach((token) => {
        const ratio = contrast(storageBar[token], storageBar.trackBackground);
        it(`${token} reaches 3:1 against trackBackground (${ratio.toFixed(2)})`, () => {
          expect(ratio).toBeGreaterThanOrEqual(3);
        });
      });

      const borderRatio = contrast(
        storageBar.trackBorder,
        tableBackdrops[themeId],
      );
      it(`trackBorder reaches 3:1 against the table surface (${borderRatio.toFixed(2)})`, () => {
        expect(borderRatio).toBeGreaterThanOrEqual(3);
      });
    });
  });
});

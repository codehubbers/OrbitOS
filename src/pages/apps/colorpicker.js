import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export const PALETTE_STORAGE_KEY = 'orbitos_color_palette';

function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-f]{6}$/i.test(clean)) return null;
  const n = parseInt(clean, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHsl({ r, g, b }) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h /= 6;
  }
  return {
    h: Math.round(h * 360),
    s: Math.round(s * 100),
    l: Math.round(l * 100),
  };
}

function luminance({ r, g, b }) {
  const lin = (v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA, hexB) {
  const rgbA = hexToRgb(hexA);
  const rgbB = hexToRgb(hexB);
  if (!rgbA || !rgbB) return 1;
  const l1 = luminance(rgbA);
  const l2 = luminance(rgbB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export default function ColorPickerApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [fg, setFg] = useState('#ffffff');
  const [bg, setBg] = useState('#1d4ed8');
  const [palette, setPalette] = useState([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PALETTE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setPalette(parsed);
      }
    } catch {
      /* ignore */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(PALETTE_STORAGE_KEY, JSON.stringify(palette));
    } catch {
      /* ignore */
    }
  }, [palette, hydrated]);

  const bgRgb = useMemo(() => hexToRgb(bg) || { r: 29, g: 78, b: 216 }, [bg]);
  const bgHsl = useMemo(() => rgbToHsl(bgRgb), [bgRgb]);
  const ratio = useMemo(() => contrastRatio(fg, bg), [fg, bg]);

  const saveColor = (hex) => {
    setPalette((prev) =>
      prev.includes(hex) ? prev : [hex, ...prev].slice(0, 16),
    );
  };

  const removeColor = (hex) => {
    setPalette((prev) => prev.filter((c) => c !== hex));
  };

  const aaNormal = ratio >= 4.5;
  const aaaNormal = ratio >= 7;

  return (
    <div
      className={`flex h-full flex-col overflow-y-auto p-5 ${appTheme.bg} ${appTheme.text}`}
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
        {/* Live Contrast Preview */}
        <div
          className="rounded-2xl border p-6 text-center shadow-sm"
          style={{ backgroundColor: bg, color: fg }}
        >
          <p className="text-xl font-bold">OrbitOS Contrast Preview</p>
          <p className="mt-1 text-sm opacity-90">
            Ratio: {ratio.toFixed(2)}:1 · WCAG AA {aaNormal ? 'Pass' : 'Fail'} ·
            AAA {aaaNormal ? 'Pass' : 'Fail'}
          </p>
        </div>

        {/* Pickers */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className={`space-y-2 rounded-xl border p-3 ${appTheme.table}`}>
            <label className="block text-xs font-semibold uppercase">
              Background
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={bg}
                onChange={(e) => setBg(e.target.value)}
                aria-label="Background color picker"
                className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent"
              />
              <input
                type="text"
                value={bg}
                onChange={(e) => setBg(e.target.value)}
                aria-label="Background hex"
                className={`flex-1 rounded border px-2 py-1 font-mono text-sm ${appTheme.input}`}
              />
              <button
                type="button"
                onClick={() => saveColor(bg)}
                className={`rounded px-2 py-1 text-xs ${appTheme.button}`}
              >
                Save
              </button>
            </div>
            <div
              className={`space-y-0.5 font-mono text-xs ${appTheme.text_subtle}`}
            >
              <div>
                rgb({bgRgb.r}, {bgRgb.g}, {bgRgb.b})
              </div>
              <div>
                hsl({bgHsl.h}, {bgHsl.s}%, {bgHsl.l}%)
              </div>
            </div>
          </div>

          <div className={`space-y-2 rounded-xl border p-3 ${appTheme.table}`}>
            <label className="block text-xs font-semibold uppercase">
              Foreground / Text
            </label>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={fg}
                onChange={(e) => setFg(e.target.value)}
                aria-label="Foreground color picker"
                className="h-9 w-12 cursor-pointer rounded border-0 bg-transparent"
              />
              <input
                type="text"
                value={fg}
                onChange={(e) => setFg(e.target.value)}
                aria-label="Foreground hex"
                className={`flex-1 rounded border px-2 py-1 font-mono text-sm ${appTheme.input}`}
              />
              <button
                type="button"
                onClick={() => saveColor(fg)}
                className={`rounded px-2 py-1 text-xs ${appTheme.button}`}
              >
                Save
              </button>
            </div>
            <div className="flex gap-1.5 text-xs">
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  aaNormal
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-red-500/20 text-red-500'
                }`}
              >
                AA {aaNormal ? 'Pass' : 'Fail'}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 font-medium ${
                  aaaNormal
                    ? 'bg-emerald-500/20 text-emerald-500'
                    : 'bg-amber-500/20 text-amber-500'
                }`}
              >
                AAA {aaaNormal ? 'Pass' : 'Fail'}
              </span>
            </div>
          </div>
        </div>

        {/* Saved Palette */}
        <div className={`rounded-xl border p-3 ${appTheme.table}`}>
          <h2
            className={`mb-2 text-xs font-semibold uppercase ${appTheme.text_subtle}`}
          >
            Saved Palette ({palette.length})
          </h2>
          {palette.length === 0 ? (
            <p className={`text-xs ${appTheme.text_subtle}`}>
              Click Save on either color to build your palette.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {palette.map((hex) => (
                <div
                  key={hex}
                  className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-xs font-mono"
                >
                  <button
                    type="button"
                    aria-label={`Apply ${hex} as background`}
                    onClick={() => setBg(hex)}
                    className="h-4 w-4 rounded border"
                    style={{ backgroundColor: hex }}
                  />
                  <span>{hex}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${hex}`}
                    onClick={() => removeColor(hex)}
                    className="text-red-500"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

const CATEGORIES = {
  length: {
    label: 'Length',
    units: {
      m: { label: 'Meters (m)', factor: 1 },
      km: { label: 'Kilometers (km)', factor: 1000 },
      cm: { label: 'Centimeters (cm)', factor: 0.01 },
      mm: { label: 'Millimeters (mm)', factor: 0.001 },
      mi: { label: 'Miles (mi)', factor: 1609.344 },
      ft: { label: 'Feet (ft)', factor: 0.3048 },
      in: { label: 'Inches (in)', factor: 0.0254 },
    },
  },
  weight: {
    label: 'Weight',
    units: {
      kg: { label: 'Kilograms (kg)', factor: 1 },
      g: { label: 'Grams (g)', factor: 0.001 },
      lb: { label: 'Pounds (lb)', factor: 0.45359237 },
      oz: { label: 'Ounces (oz)', factor: 0.0283495231 },
    },
  },
  temperature: {
    label: 'Temperature',
    units: {
      c: { label: 'Celsius (°C)' },
      f: { label: 'Fahrenheit (°F)' },
      k: { label: 'Kelvin (K)' },
    },
  },
  data: {
    label: 'Data Size',
    units: {
      b: { label: 'Bytes (B)', factor: 1 },
      kb: { label: 'Kilobytes (KB)', factor: 1024 },
      mb: { label: 'Megabytes (MB)', factor: 1024 ** 2 },
      gb: { label: 'Gigabytes (GB)', factor: 1024 ** 3 },
      tb: { label: 'Terabytes (TB)', factor: 1024 ** 4 },
    },
  },
  speed: {
    label: 'Speed',
    units: {
      ms: { label: 'm/s', factor: 1 },
      kmh: { label: 'km/h', factor: 1 / 3.6 },
      mph: { label: 'mph', factor: 0.44704 },
    },
  },
  time: {
    label: 'Time',
    units: {
      s: { label: 'Seconds (s)', factor: 1 },
      min: { label: 'Minutes (min)', factor: 60 },
      h: { label: 'Hours (h)', factor: 3600 },
      d: { label: 'Days (d)', factor: 86400 },
    },
  },
};

function convertValue(category, value, from, to) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '';
  if (from === to) return num;

  if (category === 'temperature') {
    let celsius = num;
    if (from === 'f') celsius = ((num - 32) * 5) / 9;
    if (from === 'k') celsius = num - 273.15;

    if (to === 'f') return (celsius * 9) / 5 + 32;
    if (to === 'k') return celsius + 273.15;
    return celsius;
  }

  const units = CATEGORIES[category].units;
  return (num * units[from].factor) / units[to].factor;
}

export default function ConverterApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [category, setCategory] = useState('length');
  const unitKeys = Object.keys(CATEGORIES[category].units);
  const [fromUnit, setFromUnit] = useState(unitKeys[0]);
  const [toUnit, setToUnit] = useState(unitKeys[1] || unitKeys[0]);
  const [amount, setAmount] = useState('1');
  const [history, setHistory] = useState([]);

  const handleCategoryChange = (next) => {
    setCategory(next);
    const keys = Object.keys(CATEGORIES[next].units);
    setFromUnit(keys[0]);
    setToUnit(keys[1] || keys[0]);
  };

  const result = useMemo(
    () => convertValue(category, amount, fromUnit, toUnit),
    [category, amount, fromUnit, toUnit],
  );

  const formattedResult =
    result === '' ? '—' : Number(result.toPrecision(8)).toString();

  const handleSwap = () => {
    setFromUnit(toUnit);
    setToUnit(fromUnit);
  };

  const saveToHistory = () => {
    if (result === '') return;
    setHistory((prev) =>
      [
        {
          id: Date.now(),
          text: `${amount} ${fromUnit} = ${formattedResult} ${toUnit}`,
        },
        ...prev,
      ].slice(0, 8),
    );
  };

  return (
    <div
      className={`flex h-full flex-col overflow-y-auto p-5 ${appTheme.bg} ${appTheme.text}`}
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
        <div
          role="tablist"
          aria-label="Conversion categories"
          className="flex flex-wrap gap-1.5"
        >
          {Object.entries(CATEGORIES).map(([id, cfg]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={category === id}
              onClick={() => handleCategoryChange(id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                category === id
                  ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                  : appTheme.badge
              }`}
            >
              {cfg.label}
            </button>
          ))}
        </div>

        <div className={`space-y-3 rounded-2xl border p-4 ${appTheme.table}`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <label className="flex flex-col gap-1 text-xs">
              <span>From</span>
              <select
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                aria-label="From unit"
                className={`rounded-lg border px-2.5 py-2 text-sm ${appTheme.input}`}
              >
                {unitKeys.map((k) => (
                  <option key={k} value={k}>
                    {CATEGORIES[category].units[k].label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap units"
              className={`rounded-lg px-3 py-2 text-sm font-medium ${appTheme.button}`}
            >
              ⇄
            </button>

            <label className="flex flex-col gap-1 text-xs">
              <span>To</span>
              <select
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                aria-label="To unit"
                className={`rounded-lg border px-2.5 py-2 text-sm ${appTheme.input}`}
              >
                {unitKeys.map((k) => (
                  <option key={k} value={k}>
                    {CATEGORIES[category].units[k].label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <input
            type="number"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            aria-label="Value to convert"
            className={`w-full rounded-lg border px-3 py-2 font-mono text-lg ${appTheme.input}`}
          />

          <div className="flex items-center justify-between gap-2 pt-1">
            <div
              data-testid="conversion-result"
              className="font-mono text-2xl font-bold"
            >
              {formattedResult} {toUnit}
            </div>
            <button
              type="button"
              onClick={saveToHistory}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
            >
              Save
            </button>
          </div>
        </div>

        {history.length > 0 && (
          <div className={`rounded-xl border p-3 ${appTheme.table}`}>
            <h2
              className={`mb-2 text-xs font-semibold uppercase ${appTheme.text_subtle}`}
            >
              Recent conversions
            </h2>
            <ul className="space-y-1 font-mono text-xs">
              {history.map((item) => (
                <li key={item.id}>{item.text}</li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

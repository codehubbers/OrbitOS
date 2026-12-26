import { useEffect, useMemo, useRef, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useNotification } from '@/system/services/NotificationRegistry';
import {
  WORLD_TIMEZONES,
  defaultClockSettings,
  formatCountdown,
  formatDateForZone,
  formatDurationMs,
  formatTimeForZone,
  getCityLabel,
  getClockAngles,
  getTimezoneOffsetLabel,
  loadClockSettings,
  saveClockSettings,
} from '@/lib/clock';

function AnalogClockFace({ date, timeZone, size = 148 }) {
  const { hourAngle, minuteAngle, secondAngle } = getClockAngles(
    date,
    timeZone,
  );
  const ticks = Array.from({ length: 12 }, (_, i) => i * 30);

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      role="img"
      aria-label={`Analog clock for ${getCityLabel(timeZone)}`}
      className="shrink-0"
    >
      <circle
        cx="60"
        cy="60"
        r="56"
        className="fill-white dark:fill-slate-900 stroke-slate-300 dark:stroke-slate-600"
        strokeWidth="3"
      />
      {ticks.map((angle) => (
        <line
          key={angle}
          x1="60"
          y1="10"
          x2="60"
          y2={angle % 90 === 0 ? '18' : '14'}
          stroke="currentColor"
          strokeOpacity={angle % 90 === 0 ? '0.85' : '0.4'}
          strokeWidth={angle % 90 === 0 ? '2.5' : '1.5'}
          strokeLinecap="round"
          transform={`rotate(${angle} 60 60)`}
        />
      ))}
      <line
        x1="60"
        y1="60"
        x2="60"
        y2="30"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinecap="round"
        transform={`rotate(${hourAngle} 60 60)`}
      />
      <line
        x1="60"
        y1="60"
        x2="60"
        y2="19"
        stroke="currentColor"
        strokeWidth="2.8"
        strokeLinecap="round"
        transform={`rotate(${minuteAngle} 60 60)`}
      />
      <line
        x1="60"
        y1="66"
        x2="60"
        y2="16"
        stroke="#ef4444"
        strokeWidth="1.5"
        strokeLinecap="round"
        transform={`rotate(${secondAngle} 60 60)`}
      />
      <circle cx="60" cy="60" r="3.5" fill="#ef4444" />
    </svg>
  );
}

const PRESET_TIMERS = [
  { label: '1m', seconds: 60 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '25m', seconds: 1500 },
];

export default function ClockApp() {
  const { theme } = useTheme();
  const notification = useNotification?.();
  const appTheme = theme.app;

  const [tab, setTab] = useState('world');
  const [now, setNow] = useState(() => new Date());
  const [settings, setSettings] = useState(() => defaultClockSettings());
  const [hydrated, setHydrated] = useState(false);

  // Timezone picker state
  const [tzQuery, setTzQuery] = useState('');
  const [showPicker, setShowPicker] = useState(false);

  // Stopwatch state
  const [swRunning, setSwRunning] = useState(false);
  const [swElapsed, setSwElapsed] = useState(0);
  const [swLaps, setSwLaps] = useState([]);
  const swStartRef = useRef(0);

  // Timer state
  const [timerMinutes, setTimerMinutes] = useState('5');
  const [timerSeconds, setTimerSeconds] = useState('0');
  const [timerDuration, setTimerDuration] = useState(300);
  const [timerRemaining, setTimerRemaining] = useState(300);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    setSettings(loadClockSettings());
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) {
      saveClockSettings(settings);
    }
  }, [settings, hydrated]);

  // Live clock tick
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  // Stopwatch ticker
  useEffect(() => {
    if (!swRunning) return undefined;
    swStartRef.current = Date.now() - swElapsed;
    const id = setInterval(() => {
      setSwElapsed(Date.now() - swStartRef.current);
    }, 31);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [swRunning]);

  // Timer ticker
  useEffect(() => {
    if (!timerRunning) return undefined;
    const id = setInterval(() => {
      setTimerRemaining((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          notification?.showNotification?.('Timer finished!', 'info');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [timerRunning, notification]);

  const filteredZones = useMemo(() => {
    const q = tzQuery.trim().toLowerCase();
    return WORLD_TIMEZONES.filter((item) => {
      if (settings.zones.includes(item.zone)) return false;
      if (!q) return true;
      return (
        item.city.toLowerCase().includes(q) ||
        item.zone.toLowerCase().includes(q) ||
        item.region.toLowerCase().includes(q)
      );
    });
  }, [tzQuery, settings.zones]);

  const addZone = (zone) => {
    setSettings((prev) => ({
      ...prev,
      zones: prev.zones.includes(zone) ? prev.zones : [...prev.zones, zone],
    }));
    setTzQuery('');
    setShowPicker(false);
  };

  const removeZone = (zone) => {
    setSettings((prev) => {
      if (prev.zones.length <= 1) return prev;
      const zones = prev.zones.filter((z) => z !== zone);
      const primaryZone =
        prev.primaryZone === zone ? zones[0] : prev.primaryZone;
      return { ...prev, zones, primaryZone };
    });
  };

  const setPrimary = (zone) => {
    setSettings((prev) => ({ ...prev, primaryZone: zone }));
  };

  const applyTimerPreset = (seconds) => {
    setTimerRunning(false);
    setTimerDuration(seconds);
    setTimerRemaining(seconds);
    setTimerMinutes(String(Math.floor(seconds / 60)));
    setTimerSeconds(String(seconds % 60));
  };

  const startTimerFromInputs = () => {
    if (timerRunning) {
      setTimerRunning(false);
      return;
    }
    if (timerRemaining > 0 && timerRemaining < timerDuration) {
      setTimerRunning(true);
      return;
    }
    const mins = Math.max(0, parseInt(timerMinutes || '0', 10) || 0);
    const secs = Math.max(
      0,
      Math.min(59, parseInt(timerSeconds || '0', 10) || 0),
    );
    const total = mins * 60 + secs;
    if (total <= 0) return;
    setTimerDuration(total);
    setTimerRemaining(total);
    setTimerRunning(true);
  };

  const primaryAngles = getClockAngles(now, settings.primaryZone);
  const progressPct =
    timerDuration > 0
      ? Math.min(100, (timerRemaining / timerDuration) * 100)
      : 0;

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      {/* Navigation Tabs & Controls */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-4 py-2 ${appTheme.toolbar}`}
      >
        <div role="tablist" aria-label="Clock modes" className="flex gap-1">
          {[
            { id: 'world', label: 'World Clock' },
            { id: 'stopwatch', label: 'Stopwatch' },
            { id: 'timer', label: 'Timer' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === item.id
                  ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                  : appTheme.toolbarButton
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'world' && (
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({
                  ...prev,
                  style: prev.style === 'digital' ? 'analog' : 'digital',
                }))
              }
              className={`rounded border px-2.5 py-1 font-medium ${appTheme.button}`}
              aria-label="Toggle clock style"
            >
              {settings.style === 'digital' ? 'Analog' : 'Digital'}
            </button>
            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, hour12: !prev.hour12 }))
              }
              className={`rounded border px-2.5 py-1 font-medium ${appTheme.button}`}
              aria-label="Toggle 12 or 24 hour format"
            >
              {settings.hour12 ? '12h' : '24h'}
            </button>
          </div>
        )}
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === 'world' && (
          <div className="mx-auto flex max-w-2xl flex-col gap-5">
            {/* Primary Clock */}
            <section
              aria-label="Primary clock"
              className={`flex flex-col items-center gap-2 rounded-2xl border p-6 text-center shadow-sm ${appTheme.table}`}
            >
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold">
                  {getCityLabel(settings.primaryZone)}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs ${appTheme.badge}`}
                >
                  {getTimezoneOffsetLabel(now, settings.primaryZone)}
                </span>
                <span className={`text-xs ${appTheme.text_subtle}`}>
                  {primaryAngles.isDay ? 'Day' : 'Night'}
                </span>
              </div>

              {settings.style === 'analog' ? (
                <div className="my-2">
                  <AnalogClockFace
                    date={now}
                    timeZone={settings.primaryZone}
                    size={164}
                  />
                </div>
              ) : null}

              <div className="font-mono text-4xl font-bold tabular-nums tracking-tight sm:text-5xl">
                {formatTimeForZone(now, settings.primaryZone, {
                  hour12: settings.hour12,
                })}
              </div>
              <div className={`text-sm ${appTheme.text_subtle}`}>
                {formatDateForZone(now, settings.primaryZone)} ·{' '}
                {settings.primaryZone}
              </div>
            </section>

            {/* World Clocks Header */}
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                World Clocks ({settings.zones.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowPicker((v) => !v)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${appTheme.button}`}
              >
                {showPicker ? 'Close' : '+ Add Timezone'}
              </button>
            </div>

            {/* Timezone Picker */}
            {showPicker && (
              <div className={`rounded-xl border p-3 ${appTheme.table}`}>
                <input
                  type="text"
                  value={tzQuery}
                  onChange={(e) => setTzQuery(e.target.value)}
                  placeholder="Search city, country, or timezone..."
                  aria-label="Search timezones"
                  className={`mb-2 w-full rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
                />
                <div className="max-h-48 space-y-1 overflow-y-auto">
                  {filteredZones.length === 0 ? (
                    <p className={`py-2 text-xs ${appTheme.text_subtle}`}>
                      No matching timezones found.
                    </p>
                  ) : (
                    filteredZones.map((item) => (
                      <button
                        key={item.zone}
                        type="button"
                        onClick={() => addZone(item.zone)}
                        className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${appTheme.button_subtle_hover}`}
                      >
                        <span>
                          <span className="font-medium">{item.city}</span>
                          <span
                            className={`ml-2 text-xs ${appTheme.text_subtle}`}
                          >
                            {item.region}
                          </span>
                        </span>
                        <span
                          className={`font-mono text-xs ${appTheme.text_subtle}`}
                        >
                          {getTimezoneOffsetLabel(now, item.zone)}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* Saved World Clocks Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {settings.zones.map((zone) => {
                const isPrimary = zone === settings.primaryZone;
                const angles = getClockAngles(now, zone);
                return (
                  <div
                    key={zone}
                    className={`flex flex-col gap-2 rounded-xl border p-4 ${appTheme.table} ${
                      isPrimary ? 'ring-2 ring-blue-500' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-semibold">
                          {getCityLabel(zone)}
                        </div>
                        <div className={`text-xs ${appTheme.text_subtle}`}>
                          {getTimezoneOffsetLabel(now, zone)} ·{' '}
                          {angles.isDay ? 'Day' : 'Night'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {!isPrimary && (
                          <button
                            type="button"
                            onClick={() => setPrimary(zone)}
                            className={`rounded px-2 py-0.5 text-xs ${appTheme.button_subtle_hover}`}
                            aria-label={`Set ${getCityLabel(zone)} as primary clock`}
                          >
                            Pin
                          </button>
                        )}
                        {settings.zones.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeZone(zone)}
                            className={`rounded px-2 py-0.5 text-xs text-red-500 ${appTheme.button_subtle_hover}`}
                            aria-label={`Remove ${getCityLabel(zone)}`}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3">
                      {settings.style === 'analog' && (
                        <AnalogClockFace date={now} timeZone={zone} size={72} />
                      )}
                      <div>
                        <div className="font-mono text-2xl font-semibold tabular-nums">
                          {formatTimeForZone(now, zone, {
                            hour12: settings.hour12,
                          })}
                        </div>
                        <div className={`text-xs ${appTheme.text_subtle}`}>
                          {formatDateForZone(now, zone)}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {tab === 'stopwatch' && (
          <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-4">
            <div className="font-mono text-5xl font-bold tabular-nums">
              {formatDurationMs(swElapsed)}
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSwRunning((r) => !r)}
                className={`rounded-lg px-5 py-2 text-sm font-medium ${appTheme.button}`}
              >
                {swRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                disabled={!swRunning}
                onClick={() =>
                  setSwLaps((prev) => [
                    { id: Date.now() + prev.length, time: swElapsed },
                    ...prev,
                  ])
                }
                className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-40 ${appTheme.button}`}
              >
                Lap
              </button>
              <button
                type="button"
                onClick={() => {
                  setSwRunning(false);
                  setSwElapsed(0);
                  setSwLaps([]);
                }}
                className={`rounded-lg px-4 py-2 text-sm font-medium ${appTheme.button}`}
              >
                Reset
              </button>
            </div>
            {swLaps.length > 0 && (
              <ul
                className={`w-full divide-y rounded-xl border ${appTheme.table}`}
              >
                {swLaps.map((lap, idx) => (
                  <li
                    key={lap.id}
                    className="flex justify-between px-4 py-2 text-sm font-mono"
                  >
                    <span>Lap {swLaps.length - idx}</span>
                    <span>{formatDurationMs(lap.time)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {tab === 'timer' && (
          <div className="mx-auto flex max-w-md flex-col items-center gap-5 py-4">
            <div className="font-mono text-5xl font-bold tabular-nums">
              {formatCountdown(timerRemaining)}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className="h-full bg-blue-500 transition-all"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            <div className="flex flex-wrap justify-center gap-2">
              {PRESET_TIMERS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => applyTimerPreset(preset.seconds)}
                  className={`rounded-full px-3 py-1 text-xs font-medium ${appTheme.badge}`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-xs">
                <span>Min</span>
                <input
                  type="number"
                  min="0"
                  max="999"
                  value={timerMinutes}
                  onChange={(e) => setTimerMinutes(e.target.value)}
                  className={`w-16 rounded border px-2 py-1 text-sm ${appTheme.input}`}
                />
              </label>
              <label className="flex items-center gap-1 text-xs">
                <span>Sec</span>
                <input
                  type="number"
                  min="0"
                  max="59"
                  value={timerSeconds}
                  onChange={(e) => setTimerSeconds(e.target.value)}
                  className={`w-16 rounded border px-2 py-1 text-sm ${appTheme.input}`}
                />
              </label>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={startTimerFromInputs}
                className={`rounded-lg px-5 py-2 text-sm font-medium ${appTheme.button}`}
              >
                {timerRunning ? 'Pause' : 'Start'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTimerRunning(false);
                  setTimerRemaining(timerDuration);
                }}
                className={`rounded-lg px-4 py-2 text-sm font-medium ${appTheme.button}`}
              >
                Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

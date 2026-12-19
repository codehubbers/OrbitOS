import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/context/ThemeContext';
import { getThemePresentation } from '@/themes/themePresentation';

const TICK_MS = 1000;

export function formatBytes(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes)) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  while (bytes >= 1024 && i < units.length - 1) {
    bytes /= 1024;
    i++;
  }
  return `${bytes.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

// A browser can't see real CPU usage, but it can tell how late its own
// timer fires. If a 1s timer fires 300ms late, the page was busy ~30%.
export function loadFromDelay(expectedMs, actualMs) {
  const late = Math.max(0, actualMs - expectedMs);
  return Math.min(100, (late / expectedMs) * 100);
}

export default function Monitor() {
  const { theme } = useTheme();
  const monitorPresentation = getThemePresentation(theme.id).monitor;
  const [load, setLoad] = useState(0);
  const [memory, setMemory] = useState(null);
  const [storage, setStorage] = useState(null);
  const [dateTime, setDateTime] = useState(new Date());
  const { state, dispatch } = useApp();
  const { openApps } = state;

  useEffect(() => {
    let last = performance.now();

    const tick = () => {
      const now = performance.now();
      setLoad(loadFromDelay(TICK_MS, now - last));
      last = now;
      setDateTime(new Date());
      // Chrome only; other browsers show a dash.
      setMemory(performance.memory?.usedJSHeapSize ?? null);
    };

    navigator.storage
      ?.estimate?.()
      .then((est) => setStorage(est))
      .catch(() => {});

    const timer = setInterval(tick, TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const cores =
    typeof navigator !== 'undefined' && navigator.hardwareConcurrency;

  const statCards = [
    {
      label: 'Page Load',
      value: `${load.toFixed(0)}%`,
      hint: cores ? `${cores} CPU cores` : null,
    },
    { label: 'JS Memory', value: formatBytes(memory ?? undefined) },
    {
      label: 'Site Storage',
      value: formatBytes(storage?.usage),
      hint: storage?.quota ? `of ${formatBytes(storage.quota)}` : null,
    },
  ];

  return (
    <div className={`${theme.app.bg} ${theme.app.text} h-full`}>
      <div className="relative flex flex-col gap-6 p-4">
        <section aria-label="System resource usage">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {statCards.map(({ label, value, hint }) => (
              <div
                key={label}
                className={`rounded-xl border p-4 shadow-sm ${theme.app.table}`}
              >
                <p
                  className={`text-xs font-medium uppercase tracking-wide ${monitorPresentation.mutedText}`}
                >
                  {label}
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums">
                  {value}
                </p>
                {hint && (
                  <p
                    className={`mt-1 text-xs ${monitorPresentation.mutedText}`}
                  >
                    {hint}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="running-processes-heading">
          <div className="mb-3 flex items-center justify-between gap-3">
            <h4
              id="running-processes-heading"
              className="text-lg font-semibold"
            >
              Running Processes
            </h4>
            <span className={`text-xs ${monitorPresentation.mutedText}`}>
              {openApps.length}{' '}
              {openApps.length === 1 ? 'process' : 'processes'}
            </span>
          </div>

          <div
            className={`overflow-hidden rounded-xl border shadow-sm ${theme.app.table}`}
          >
            <table className="w-full text-left text-sm">
              <thead className={theme.app.tableHeader}>
                <tr>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    App
                  </th>
                  <th scope="col" className="px-4 py-3 font-semibold">
                    PID
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-right font-semibold"
                  >
                    Actions
                  </th>
                </tr>
              </thead>

              <tbody className={`divide-y ${theme.app.tableCell}`}>
                {openApps.map((app) => (
                  <tr
                    key={app.id}
                    className={`${theme.app.tableCell} ${monitorPresentation.rowHover} transition-colors`}
                  >
                    <td className="px-4 py-3 font-medium">{app.name}</td>
                    <td className="px-4 py-3 tabular-nums">{app.processId}</td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          dispatch({ type: 'CLOSE_APP', payload: app.id })
                        }
                        aria-label={`Close ${app.name}`}
                        className="rounded-md px-2 py-1 font-medium text-red-500 transition-colors hover:bg-red-500/10 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                      >
                        Close
                      </button>
                    </td>
                  </tr>
                ))}

                {openApps.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className={`px-4 py-8 text-center italic ${monitorPresentation.mutedText}`}
                    >
                      No apps are currently running.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div
          aria-label="System date and time"
          className={`flex items-center justify-end gap-2 text-xs ${monitorPresentation.mutedText}`}
        >
          <span>{dateTime.toLocaleTimeString()}</span>
          <span aria-hidden="true">·</span>
          <span>{dateTime.toLocaleDateString()}</span>
        </div>
      </div>
    </div>
  );
}

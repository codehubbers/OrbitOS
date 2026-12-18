import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/context/ThemeContext';
import { getThemePresentation } from '@/themes/themePresentation';

// Fake system stats generator used by the demo monitor.
function getFakeStats() {
  return {
    cpu: (Math.random() * 100).toFixed(1),
    ram: (Math.random() * 16).toFixed(1),
    storage: (Math.random() * 512).toFixed(1),
  };
}

export default function Monitor() {
  const { theme } = useTheme();
  const monitorPresentation = getThemePresentation(theme.id).monitor;
  const [stats, setStats] = useState(getFakeStats());
  const [dateTime, setDateTime] = useState(new Date());
  const { state, dispatch } = useApp();
  const { openApps } = state;

  useEffect(() => {
    const statsInterval = setInterval(() => {
      setStats(getFakeStats());
    }, 1500);

    const clockInterval = setInterval(() => {
      setDateTime(new Date());
    }, 1000);

    return () => {
      clearInterval(statsInterval);
      clearInterval(clockInterval);
    };
  }, []);

  const statCards = [
    { label: 'CPU Usage', value: `${stats.cpu}%` },
    { label: 'RAM Usage', value: `${stats.ram} GB` },
    { label: 'Storage Used', value: `${stats.storage} GB` },
  ];

  return (
    <div className={`${theme.app.bg} ${theme.app.text} h-full`}>
      <div className="relative flex flex-col gap-6 p-4">
        <section aria-label="System resource usage">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {statCards.map(({ label, value }) => (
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
            <table className="w-full text-start text-sm">
              <thead className={theme.app.tableHeader}>
                <tr>
                  <th
                    scope="col"
                    className="px-4 py-3 text-start font-semibold"
                  >
                    App
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-start font-semibold"
                  >
                    PID
                  </th>
                  <th scope="col" className="px-4 py-3 text-end font-semibold">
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
                    <td className="px-4 py-3 text-end">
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

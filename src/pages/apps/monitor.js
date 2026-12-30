import React, { useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useI18n } from '@/context/I18nContext';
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
  const { t, locale } = useI18n();
  const monitorPresentation = getThemePresentation(theme.id).monitor;
  const [stats, setStats] = useState(getFakeStats());
  const [dateTime, setDateTime] = useState(new Date());
  const { state, dispatch } = useApp();
  const { openApps } = state;

  // Built-in app names are translatable; unknown (store-installed) apps keep
  // the name their manifest shipped with.
  const appName = (app) => {
    const key = `apps.${app.id}`;
    const translated = t(key);
    return translated === key ? app.name : translated;
  };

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
    { id: 'cpu', label: t('monitor.cpuUsage'), value: `${stats.cpu}%` },
    { id: 'ram', label: t('monitor.ramUsage'), value: `${stats.ram} GB` },
    {
      id: 'storage',
      label: t('monitor.storageUsed'),
      value: `${stats.storage} GB`,
    },
  ];

  const processCountText = t(
    openApps.length === 1
      ? 'monitor.processCountOne'
      : 'monitor.processCountOther',
    { count: openApps.length },
  );

  return (
    <div className={`${theme.app.bg} ${theme.app.text} h-full`}>
      <div className="relative flex flex-col gap-6 p-4">
        <section aria-label={t('monitor.resourceUsageLabel')}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {statCards.map(({ id, label, value }) => (
              <div
                key={id}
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
              {t('monitor.runningProcesses')}
            </h4>
            <span className={`text-xs ${monitorPresentation.mutedText}`}>
              {processCountText}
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
                    {t('monitor.columns.app')}
                  </th>
                  <th
                    scope="col"
                    className="px-4 py-3 text-start font-semibold"
                  >
                    {t('monitor.columns.pid')}
                  </th>
                  <th scope="col" className="px-4 py-3 text-end font-semibold">
                    {t('monitor.columns.actions')}
                  </th>
                </tr>
              </thead>

              <tbody className={`divide-y ${theme.app.tableCell}`}>
                {openApps.map((app) => {
                  const displayName = appName(app);
                  return (
                    <tr
                      key={app.id}
                      className={`${theme.app.tableCell} ${monitorPresentation.rowHover} transition-colors`}
                    >
                      <td className="px-4 py-3 font-medium">{displayName}</td>
                      <td className="px-4 py-3 tabular-nums">
                        {app.processId ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          type="button"
                          onClick={() =>
                            dispatch({ type: 'CLOSE_APP', payload: app.id })
                          }
                          aria-label={t('monitor.closeApp', {
                            name: displayName,
                          })}
                          className="rounded-md px-2 py-1 font-medium text-red-500 transition-colors hover:bg-red-500/10 hover:text-red-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                        >
                          {t('monitor.close')}
                        </button>
                      </td>
                    </tr>
                  );
                })}

                {openApps.length === 0 && (
                  <tr>
                    <td
                      colSpan={3}
                      className={`px-4 py-8 text-center italic ${monitorPresentation.mutedText}`}
                    >
                      {t('monitor.noRunningApps')}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div
          aria-label={t('monitor.systemDateTime')}
          className={`flex items-center justify-end gap-2 text-xs ${monitorPresentation.mutedText}`}
        >
          <span>{dateTime.toLocaleTimeString(locale)}</span>
          <span aria-hidden="true">·</span>
          <span>{dateTime.toLocaleDateString(locale)}</span>
        </div>
      </div>
    </div>
  );
}

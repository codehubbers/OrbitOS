import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useOptionalCollaboration } from '@/context/CollaborationContext';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { getThemePresentation } from '@/themes/themePresentation';

const HISTORY_LIMIT = 24;
const SAMPLE_INTERVAL_MS = 1500;
const SESSION_STARTED_AT = Date.now();

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = bytes / 1024 ** exponent;
  const formatted = exponent === 0 ? Math.round(value) : value.toFixed(1);
  return `${formatted} ${units[exponent]}`;
}

export function formatDuration(totalSeconds) {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const seconds = safeSeconds % 60;
  return [hours, minutes, seconds]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function readHeapMemory() {
  if (typeof performance === 'undefined' || !performance.memory) {
    return { supported: false };
  }
  const { usedJSHeapSize, totalJSHeapSize, jsHeapSizeLimit } =
    performance.memory;
  if (
    !Number.isFinite(usedJSHeapSize) ||
    !Number.isFinite(jsHeapSizeLimit) ||
    jsHeapSizeLimit <= 0
  ) {
    return { supported: false };
  }
  const percent = Math.min(
    100,
    Math.max(0, (usedJSHeapSize / jsHeapSizeLimit) * 100),
  );
  return {
    supported: true,
    usedBytes: usedJSHeapSize,
    totalBytes: Number.isFinite(totalJSHeapSize)
      ? totalJSHeapSize
      : usedJSHeapSize,
    limitBytes: jsHeapSizeLimit,
    percent,
  };
}

function Sparkline({ values, maxValue, label }) {
  const width = 240;
  const height = 48;
  const padding = 4;
  const safeMax = maxValue > 0 ? maxValue : 1;
  const series = values.length === 1 ? [values[0], values[0]] : values;
  const usableWidth = width - padding * 2;
  const usableHeight = height - padding * 2;

  const points = series.map((val, index) => {
    const x =
      padding +
      (series.length > 1 ? (index / (series.length - 1)) * usableWidth : 0);
    const ratio = Math.min(1, Math.max(0, val / safeMax));
    const y = padding + usableHeight - ratio * usableHeight;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });

  const linePoints = points.join(' ');
  const areaPoints = `${padding},${height - padding} ${linePoints} ${
    width - padding
  },${height - padding}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      role="img"
      aria-label={label}
      className="h-12 w-full overflow-visible"
      preserveAspectRatio="none"
    >
      {[0.25, 0.5, 0.75].map((fraction) => {
        const guideY = padding + usableHeight * fraction;
        return (
          <line
            key={fraction}
            x1={padding}
            y1={guideY}
            x2={width - padding}
            y2={guideY}
            stroke="currentColor"
            strokeOpacity="0.12"
            strokeDasharray="3 3"
          />
        );
      })}
      <polygon points={areaPoints} fill="currentColor" fillOpacity="0.12" />
      <polyline
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={linePoints}
      />
    </svg>
  );
}

export default function Monitor() {
  const { theme } = useTheme();
  const { t, locale } = useI18n();
  const monitorPresentation = getThemePresentation(theme.id).monitor;
  const { state, dispatch } = useApp();
  const { openApps = [], windowGroups = [] } = state;
  const collaboration = useOptionalCollaboration();
  const isSocketConnected = Boolean(
    collaboration?.socket && collaboration.socket.connected !== false,
  );

  const [storageState, setStorageState] = useState({
    status: 'loading',
    totalBytes: 0,
    fileCount: 0,
  });
  const [heapMemory, setHeapMemory] = useState(() => readHeapMemory());
  const [dateTime, setDateTime] = useState(() => new Date());
  const [uptimeSeconds, setUptimeSeconds] = useState(() =>
    Math.max(0, Math.floor((Date.now() - SESSION_STARTED_AT) / 1000)),
  );
  const [history, setHistory] = useState(() => {
    const initialHeap = readHeapMemory();
    return [
      {
        heapPercent: initialHeap.supported ? initialHeap.percent : null,
        openApps: openApps.length,
      },
    ];
  });

  const openAppsCountRef = useRef(openApps.length);
  openAppsCountRef.current = openApps.length;

  const storageAbortRef = useRef(null);

  const fetchStorage = useCallback(async () => {
    if (typeof fetch !== 'function') {
      setStorageState({ status: 'unavailable', totalBytes: 0, fileCount: 0 });
      return;
    }

    if (storageAbortRef.current) {
      storageAbortRef.current.abort();
    }
    const controller = new AbortController();
    storageAbortRef.current = controller;

    setStorageState((prev) => ({ ...prev, status: 'loading' }));

    try {
      const response = await fetch('/api/files?meta=1', {
        signal: controller.signal,
      });

      if (response.status === 401) {
        setStorageState({
          status: 'unauthenticated',
          totalBytes: 0,
          fileCount: 0,
        });
        return;
      }

      if (!response.ok) {
        setStorageState({ status: 'unavailable', totalBytes: 0, fileCount: 0 });
        return;
      }

      const data = await response.json();
      const files = Array.isArray(data?.files) ? data.files : [];
      const totalBytes = files.reduce(
        (sum, file) =>
          sum +
          (typeof file?.size === 'number' && Number.isFinite(file.size)
            ? Math.max(0, file.size)
            : 0),
        0,
      );
      setStorageState({
        status: 'ready',
        totalBytes,
        fileCount: files.length,
      });
    } catch (error) {
      if (error?.name === 'AbortError') return;
      setStorageState({ status: 'unavailable', totalBytes: 0, fileCount: 0 });
    }
  }, []);

  useEffect(() => {
    fetchStorage();
    return () => {
      storageAbortRef.current?.abort();
    };
  }, [fetchStorage]);

  useEffect(() => {
    const sampleInterval = setInterval(() => {
      const nextHeap = readHeapMemory();
      setHeapMemory(nextHeap);
      setHistory((prev) => [
        ...prev.slice(-(HISTORY_LIMIT - 1)),
        {
          heapPercent: nextHeap.supported ? nextHeap.percent : null,
          openApps: openAppsCountRef.current,
        },
      ]);
    }, SAMPLE_INTERVAL_MS);

    const clockInterval = setInterval(() => {
      const now = Date.now();
      setDateTime(new Date(now));
      setUptimeSeconds(
        Math.max(0, Math.floor((now - SESSION_STARTED_AT) / 1000)),
      );
    }, 1000);

    return () => {
      clearInterval(sampleInterval);
      clearInterval(clockInterval);
    };
  }, []);

  // Built-in app names are translatable; unknown (store-installed) apps keep
  // the name their manifest shipped with.
  const appName = (app) => {
    const key = `apps.${app.id}`;
    const translated = t(key);
    return translated === key ? app.name : translated;
  };

  const storageValue =
    storageState.status === 'ready'
      ? formatBytes(storageState.totalBytes)
      : storageState.status === 'loading'
        ? t('monitor.storageLoading')
        : storageState.status === 'unauthenticated'
          ? t('monitor.storageSignIn')
          : t('monitor.storageUnavailable');

  const storageDetail =
    storageState.status === 'ready'
      ? t(
          storageState.fileCount === 1
            ? 'monitor.fileCountOne'
            : 'monitor.fileCountOther',
          { count: storageState.fileCount },
        )
      : t('monitor.storageFromWorkspace');

  const heapValue = heapMemory.supported
    ? formatBytes(heapMemory.usedBytes)
    : t('monitor.unavailableShort');

  const heapDetail = heapMemory.supported
    ? t('monitor.heapDetail', {
        limit: formatBytes(heapMemory.limitBytes),
        percent: heapMemory.percent.toFixed(1),
      })
    : t('monitor.heapUnsupported');

  const groupsCountText = t(
    windowGroups.length === 1
      ? 'monitor.groupCountOne'
      : 'monitor.groupCountOther',
    { count: windowGroups.length },
  );

  const processCountText = t(
    openApps.length === 1
      ? 'monitor.processCountOne'
      : 'monitor.processCountOther',
    { count: openApps.length },
  );

  const heapSeries = history
    .map((point) => point.heapPercent)
    .filter((value) => typeof value === 'number');
  const appSeries = history.map((point) => point.openApps);
  const maxAppsObserved = Math.max(1, ...appSeries);
  const appSparklineScale = Math.max(4, maxAppsObserved + 1);

  return (
    <div className={`${theme.app.bg} ${theme.app.text} h-full overflow-y-auto`}>
      <div className="relative flex flex-col gap-6 p-4">
        <section aria-label={t('monitor.resourceUsageLabel')}>
          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            <div
              className={`flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-4 shadow-sm ${theme.app.table}`}
            >
              <div>
                <p
                  className={`truncate text-xs font-medium uppercase tracking-wide ${monitorPresentation.mutedText}`}
                >
                  {t('monitor.storageUsed')}
                </p>
                <p className="mt-2 truncate text-2xl font-semibold tabular-nums">
                  {storageValue}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2">
                <p
                  className={`truncate text-xs ${monitorPresentation.mutedText}`}
                >
                  {storageDetail}
                </p>
                <button
                  type="button"
                  onClick={fetchStorage}
                  disabled={storageState.status === 'loading'}
                  aria-label={t('monitor.refreshStorage')}
                  className={`shrink-0 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors disabled:opacity-50 ${theme.app.button}`}
                >
                  {t('monitor.refresh')}
                </button>
              </div>
            </div>

            <div
              className={`flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-4 shadow-sm ${theme.app.table}`}
            >
              <div>
                <p
                  className={`truncate text-xs font-medium uppercase tracking-wide ${monitorPresentation.mutedText}`}
                >
                  {t('monitor.heapMemory')}
                </p>
                <p className="mt-2 truncate text-2xl font-semibold tabular-nums">
                  {heapValue}
                </p>
              </div>
              <p
                className={`truncate text-xs ${monitorPresentation.mutedText}`}
              >
                {heapDetail}
              </p>
            </div>

            <div
              className={`flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-4 shadow-sm ${theme.app.table}`}
            >
              <div>
                <p
                  className={`truncate text-xs font-medium uppercase tracking-wide ${monitorPresentation.mutedText}`}
                >
                  {t('monitor.workspaceActivity')}
                </p>
                <p className="mt-2 truncate text-2xl font-semibold tabular-nums whitespace-nowrap">
                  {processCountText}
                </p>
              </div>
              <p
                className={`truncate text-xs ${monitorPresentation.mutedText}`}
              >
                {groupsCountText}
              </p>
            </div>

            <div
              className={`flex min-w-0 flex-col justify-between gap-2 rounded-xl border p-4 shadow-sm ${theme.app.table}`}
            >
              <div>
                <p
                  className={`truncate text-xs font-medium uppercase tracking-wide ${monitorPresentation.mutedText}`}
                >
                  {t('monitor.collaborationStatus')}
                </p>
                <div className="mt-2 flex min-w-0 items-center gap-2">
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                      isSocketConnected ? 'bg-emerald-500' : 'bg-amber-500'
                    }`}
                  />
                  <p className="truncate text-xl font-semibold">
                    {isSocketConnected
                      ? t('monitor.connected')
                      : t('monitor.disconnected')}
                  </p>
                </div>
              </div>
              <p
                className={`truncate text-xs tabular-nums ${monitorPresentation.mutedText}`}
              >
                {t('monitor.uptimeLabel', {
                  duration: formatDuration(uptimeSeconds),
                })}
              </p>
            </div>
          </div>
        </section>

        <section aria-labelledby="live-history-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h4 id="live-history-heading" className="text-lg font-semibold">
              {t('monitor.liveHistory')}
            </h4>
            <span className={`text-xs ${monitorPresentation.mutedText}`}>
              {t('monitor.sampleInterval')}
            </span>
          </div>

          <div className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]">
            <div
              className={`min-w-0 rounded-xl border p-4 shadow-sm ${theme.app.table}`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">
                  {t('monitor.heapHistoryTitle')}
                </span>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 text-xs tabular-nums ${theme.app.badge}`}
                >
                  {heapMemory.supported
                    ? `${heapMemory.percent.toFixed(1)}%`
                    : t('monitor.unavailableShort')}
                </span>
              </div>

              {heapMemory.supported && heapSeries.length > 0 ? (
                <>
                  <Sparkline
                    values={heapSeries}
                    maxValue={100}
                    label={t('monitor.heapSparklineLabel')}
                  />
                  <div
                    role="progressbar"
                    aria-label={t('monitor.heapProgressLabel')}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(heapMemory.percent)}
                    className={`mt-2 h-2 w-full overflow-hidden rounded-full ${theme.app.badge}`}
                  >
                    <div
                      className="h-full bg-current transition-all duration-300"
                      style={{ width: `${Math.min(100, heapMemory.percent)}%` }}
                    />
                  </div>
                </>
              ) : (
                <p
                  className={`py-4 text-xs italic ${monitorPresentation.mutedText}`}
                >
                  {t('monitor.heapUnsupported')}
                </p>
              )}
            </div>

            <div
              className={`min-w-0 rounded-xl border p-4 shadow-sm ${theme.app.table}`}
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="truncate text-sm font-medium">
                  {t('monitor.appsHistoryTitle')}
                </span>
                <span
                  className={`shrink-0 rounded px-2 py-0.5 text-xs tabular-nums ${theme.app.badge}`}
                >
                  {openApps.length}
                </span>
              </div>
              <Sparkline
                values={appSeries}
                maxValue={appSparklineScale}
                label={t('monitor.appsSparklineLabel')}
              />
              <div
                role="progressbar"
                aria-label={t('monitor.appsProgressLabel')}
                aria-valuemin={0}
                aria-valuemax={appSparklineScale}
                aria-valuenow={openApps.length}
                className={`mt-2 h-2 w-full overflow-hidden rounded-full ${theme.app.badge}`}
              >
                <div
                  className="h-full bg-current transition-all duration-300"
                  style={{
                    width: `${Math.min(100, (openApps.length / appSparklineScale) * 100)}%`,
                  }}
                />
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="running-processes-heading">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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

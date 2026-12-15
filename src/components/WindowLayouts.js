import { useEffect, useId, useRef, useState } from 'react';
import { LayoutTemplate } from 'lucide-react';
import { useI18n } from '@/context/I18nContext';
import {
  desktopArea,
  fitWindow,
  MAX_LAYOUT_NAME,
  MAX_LAYOUTS,
  readWindowLayouts,
  saveWindowBounds,
  writeWindowLayouts,
} from '@/lib/windowLayouts';

export default function WindowLayouts({
  userId,
  state,
  dispatch,
  availableApps,
  theme,
}) {
  const { t } = useI18n();
  const dialog = useRef(null);
  const titleId = useId();
  const [layouts, setLayouts] = useState([]);
  const [name, setName] = useState('');
  const [status, setStatus] = useState('');
  const triggerClassName = [
    'rounded p-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current',
    theme.text?.startMenu || '',
  ]
    .filter(Boolean)
    .join(' ');
  const dialogClassName = [
    'w-[28rem] max-w-[90vw] max-h-[80vh] rounded-xl border p-4 shadow-xl backdrop:bg-black/50',
    theme.window?.bg || '',
    theme.window?.text || '',
  ]
    .filter(Boolean)
    .join(' ');
  const available = new Map(availableApps.map((app) => [app.id, app]));
  const openApps = state.openApps.filter(
    (app) => !app.groupId && !app.isMinimized && available.has(app.id),
  );

  useEffect(() => {
    setLayouts([]);
    setName('');
    setStatus('');
    dialog.current?.close?.();
  }, [userId]);

  const persist = (next) => {
    if (!writeWindowLayouts(userId, next)) {
      setStatus(t('windowLayouts.storageError'));
      return false;
    }
    setLayouts(next);
    return true;
  };

  const save = (event) => {
    event.preventDefault();
    const layoutName = name.trim().slice(0, MAX_LAYOUT_NAME);
    if (!layoutName) return;

    const area = desktopArea();
    const windows = openApps.flatMap((app) => {
      const element = document.querySelector(
        `[data-testid="app-window-${CSS.escape(app.id)}"]`,
      );
      if (!element) return [];

      const rect = element.getBoundingClientRect();
      return [
        {
          id: app.id,
          bounds: saveWindowBounds(
            {
              position: { x: rect.left, y: rect.top },
              size: { width: rect.width, height: rect.height },
            },
            area,
          ),
          isMinimized: false,
          zIndex: app.zIndex,
        },
      ];
    });

    if (!windows.length) {
      setStatus(t('windowLayouts.noWindows'));
      return;
    }

    const current = readWindowLayouts(userId);
    if (
      current.some(
        (layout) => layout.name.toLowerCase() === layoutName.toLowerCase(),
      )
    ) {
      setStatus(t('windowLayouts.duplicate'));
      return;
    }
    if (current.length >= MAX_LAYOUTS) {
      setStatus(t('windowLayouts.limit', { count: MAX_LAYOUTS }));
      return;
    }

    if (persist([...current, { name: layoutName, windows }])) {
      setName('');
      setStatus(t('windowLayouts.saved'));
    }
  };

  const restore = (layout) => {
    const area = desktopArea();
    const entries = layout.windows
      .filter(({ id }) => available.has(id))
      .sort((a, b) => a.zIndex - b.zIndex);

    if (!entries.length) {
      setStatus(t('windowLayouts.unavailable'));
      return;
    }

    entries.forEach(({ id }) =>
      dispatch({ type: 'OPEN_APP', payload: available.get(id) }),
    );
    dispatch({
      type: 'PLACE_WINDOWS',
      payload: entries.map((entry) => ({
        id: entry.id,
        bounds: fitWindow(entry.bounds, area),
      })),
    });

    const active =
      entries.findLast((entry) => !entry.isMinimized) ||
      entries[entries.length - 1];
    dispatch({ type: 'RESTORE_APP', payload: { appId: active.id } });
    entries
      .filter((entry) => entry.isMinimized)
      .forEach(({ id }) =>
        dispatch({ type: 'MINIMIZE_APP', payload: { appId: id } }),
      );
    dialog.current?.close();
  };

  return (
    <>
      <button
        type="button"
        aria-label={t('windowLayouts.title')}
        title={t('windowLayouts.title')}
        onClick={() => {
          setLayouts(readWindowLayouts(userId));
          setStatus('');
          dialog.current?.showModal();
        }}
        className={triggerClassName}
      >
        <LayoutTemplate size={19} aria-hidden="true" />
      </button>
      <dialog
        ref={dialog}
        aria-labelledby={titleId}
        className={dialogClassName}
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id={titleId} className="font-semibold">
            {t('windowLayouts.title')}
          </h2>
          <button
            type="button"
            className="underline"
            onClick={() => dialog.current?.close()}
          >
            {t('windowLayouts.close')}
          </button>
        </div>
        <form className="flex flex-wrap items-end gap-2" onSubmit={save}>
          <label className="grid flex-1 gap-1">
            {t('windowLayouts.name')}
            <input
              required
              maxLength={MAX_LAYOUT_NAME}
              value={name}
              onChange={(event) => setName(event.target.value)}
              className={`rounded border p-2 ${theme.window?.bg || ''}`}
            />
          </label>
          <button type="submit" className="rounded border px-3 py-2">
            {t('windowLayouts.save')}
          </button>
        </form>
        <div role="status" className="mt-2 text-sm">
          {status}
        </div>
        {layouts.length === 0 && (
          <p className="mt-3 text-sm">{t('windowLayouts.empty')}</p>
        )}
        <ul className="divide-y">
          {layouts.map((layout) => (
            <li
              key={layout.name}
              className="flex items-center gap-2 py-2"
            >
              <button
                type="button"
                className="min-w-0 flex-1 truncate text-left underline"
                onClick={() => restore(layout)}
              >
                {layout.name}
              </button>
              <button
                type="button"
                className="rounded border px-2 py-1"
                onClick={() => {
                  if (
                    persist(
                      readWindowLayouts(userId).filter(
                        (item) => item.name !== layout.name,
                      ),
                    )
                  ) {
                    setStatus(t('windowLayouts.removed'));
                  }
                }}
              >
                {t('windowLayouts.delete')}
              </button>
            </li>
          ))}
        </ul>
      </dialog>
    </>
  );
}

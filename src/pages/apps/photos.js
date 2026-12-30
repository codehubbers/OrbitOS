// src/pages/apps/photos.js
//
// Photos (#85): a gallery of the user's image files and a viewer with zoom,
// pan, rotate, keyboard navigation and a slideshow. Images come from the same
// /api/files endpoints the File Manager uses; File Manager opens images here
// through src/system/services/FileAssociations.js.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import {
  isImageFile,
  PHOTOS_OPEN_EVENT,
  takePendingPhoto,
} from '@/system/services/FileAssociations';

const MIN_ZOOM = 1;
const MAX_ZOOM = 8;
const ZOOM_STEP = 1.25;
export const SLIDESHOW_INTERVAL_MS = 3000;

const RESET_VIEW = { zoom: 1, x: 0, y: 0, rotation: 0 };

const fileId = (file) => String(file._id || file.id);
const imageUrl = (file) => `/api/files/${encodeURIComponent(fileId(file))}`;
const clampZoom = (z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));

// Zooms to `zoom` keeping the image point under (px, py) — measured from the
// stage centre — where it is.
function zoomAt(view, zoom, px = 0, py = 0) {
  const next = clampZoom(zoom);
  if (next === MIN_ZOOM) return { ...view, zoom: next, x: 0, y: 0 };
  const ratio = next / view.zoom;
  return {
    ...view,
    zoom: next,
    x: px - (px - view.x) * ratio,
    y: py - (py - view.y) * ratio,
  };
}

// Position of (clientX, clientY) relative to the centre of `el`, for zooming
// towards the cursor.
function fromCentre(el, clientX, clientY) {
  const rect = el?.getBoundingClientRect();
  if (!rect || !rect.width) return [0, 0];
  return [
    clientX - rect.left - rect.width / 2,
    clientY - rect.top - rect.height / 2,
  ];
}

const errorMessage = (status, t) =>
  status === 401
    ? t('photos.errors.signIn')
    : status === 503
      ? t('photos.errors.storageUnavailable')
      : t('photos.errors.loadFailed', { status });

function Gallery({ files, theme, t, onOpen, thumbRefs }) {
  return (
    <ul
      className="grid gap-2 p-1"
      style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(120px, 1fr))' }}
      aria-label={t('photos.galleryLabel')}
    >
      {files.map((file, index) => (
        <li
          key={fileId(file)}
          // Lets the browser skip layout and paint for off-screen tiles, so
          // the grid stays smooth with hundreds of photos.
          style={{
            contentVisibility: 'auto',
            containIntrinsicSize: '120px 120px',
          }}
        >
          <button
            type="button"
            ref={(el) => {
              if (el) thumbRefs.current.set(fileId(file), el);
              else thumbRefs.current.delete(fileId(file));
            }}
            onClick={() => onOpen(index)}
            className={`block w-full aspect-square overflow-hidden rounded-lg border ${theme.app.table} focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500`}
            aria-label={t('photos.openPhoto', { name: file.name })}
            title={file.name}
          >
            <img
              src={imageUrl(file)}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
              className="w-full h-full object-cover"
            />
          </button>
        </li>
      ))}
    </ul>
  );
}

function Viewer({
  files,
  index,
  theme,
  t,
  onIndexChange,
  onClose,
  onSetWallpaper,
}) {
  const file = files[index];
  const [view, setView] = useState(RESET_VIEW);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const rootRef = useRef(null);
  const stageRef = useRef(null);
  const pointers = useRef(new Map());
  const pinch = useRef(null);

  const count = files.length;
  const next = useCallback(
    () => onIndexChange((index + 1) % count),
    [index, count, onIndexChange],
  );
  const prev = useCallback(
    () => onIndexChange((index - 1 + count) % count),
    [index, count, onIndexChange],
  );

  // Each photo starts fitted and upright.
  useEffect(() => {
    setView(RESET_VIEW);
  }, [index]);

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!playing || count < 2) return undefined;
    const timer = setInterval(next, SLIDESHOW_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [playing, count, next]);

  // React registers wheel listeners as passive, so preventDefault (to stop
  // the window scrolling while zooming) needs a native listener.
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const onWheel = (e) => {
      e.preventDefault();
      const [px, py] = fromCentre(stage, e.clientX, e.clientY);
      const factor = Math.exp(-e.deltaY * 0.0015);
      setView((v) => zoomAt(v, v.zoom * factor, px, py));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  const distance = () => {
    const [a, b] = [...pointers.current.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const onPointerDown = (e) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2) {
      pinch.current = { distance: distance(), zoom: view.zoom };
    }
    setDragging(true);
  };

  const onPointerMove = (e) => {
    const last = pointers.current.get(e.pointerId);
    if (!last) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 2 && pinch.current?.distance) {
      const pts = [...pointers.current.values()];
      const [px, py] = fromCentre(
        stageRef.current,
        (pts[0].x + pts[1].x) / 2,
        (pts[0].y + pts[1].y) / 2,
      );
      const zoom = (pinch.current.zoom * distance()) / pinch.current.distance;
      setView((v) => zoomAt(v, zoom, px, py));
    } else if (pointers.current.size === 1) {
      const dx = e.clientX - last.x;
      const dy = e.clientY - last.y;
      setView((v) => (v.zoom > 1 ? { ...v, x: v.x + dx, y: v.y + dy } : v));
    }
  };

  const onPointerUp = (e) => {
    pointers.current.delete(e.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) setDragging(false);
  };

  const zoomBy = (factor) => setView((v) => zoomAt(v, v.zoom * factor));
  const rotate = (deg) =>
    setView((v) => ({ ...v, rotation: (v.rotation + deg + 360) % 360 }));

  const close = () => {
    setPlaying(false);
    onClose();
  };

  const onKeyDown = (e) => {
    const handlers = {
      ArrowRight: next,
      ArrowLeft: prev,
      Escape: close,
      '+': () => zoomBy(ZOOM_STEP),
      '=': () => zoomBy(ZOOM_STEP),
      '-': () => zoomBy(1 / ZOOM_STEP),
      0: () => setView(RESET_VIEW),
      r: () => rotate(90),
      R: () => rotate(-90),
    };
    const handler = handlers[e.key];
    if (!handler) return;
    e.preventDefault();
    e.stopPropagation();
    handler();
  };

  if (!file) return null;

  const btn = `px-2 py-1 rounded text-sm ${theme.app.button} disabled:opacity-50`;

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={t('photos.viewerLabel', { name: file.name })}
      aria-roledescription={t('photos.viewerRoleDescription')}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="flex flex-col h-full min-h-0 focus:outline-none"
    >
      <div
        role="toolbar"
        aria-label={t('photos.viewerControls')}
        className="flex flex-wrap items-center gap-1 pb-2"
      >
        <button
          type="button"
          className={btn}
          onClick={close}
          aria-label={t('photos.backToGalleryLabel')}
        >
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            ←
          </span>{' '}
          {t('photos.backToGallery')}
        </button>
        <span
          className={`flex-1 min-w-0 px-2 text-sm truncate ${theme.app.text_subtle}`}
          title={file.name}
        >
          {file.name} · {index + 1} / {count}
        </span>
        <button
          type="button"
          className={btn}
          onClick={prev}
          disabled={count < 2}
          aria-label={t('photos.previousPhoto')}
        >
          ‹
        </button>
        <button
          type="button"
          className={btn}
          onClick={next}
          disabled={count < 2}
          aria-label={t('photos.nextPhoto')}
        >
          ›
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => zoomBy(1 / ZOOM_STEP)}
          disabled={view.zoom <= MIN_ZOOM}
          aria-label={t('photos.zoomOut')}
        >
          −
        </button>
        <span
          className={`w-12 text-center text-xs ${theme.app.text_subtle}`}
          aria-live="polite"
        >
          {Math.round(view.zoom * 100)}%
        </span>
        <button
          type="button"
          className={btn}
          onClick={() => zoomBy(ZOOM_STEP)}
          disabled={view.zoom >= MAX_ZOOM}
          aria-label={t('photos.zoomIn')}
        >
          +
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setView(RESET_VIEW)}
          aria-label={t('photos.resetViewLabel')}
        >
          {t('photos.fit')}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => rotate(-90)}
          aria-label={t('photos.rotateLeft')}
        >
          ⟲
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => rotate(90)}
          aria-label={t('photos.rotateRight')}
        >
          ⟳
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => setPlaying((p) => !p)}
          disabled={count < 2}
          aria-pressed={playing}
          aria-label={t(
            playing ? 'photos.pauseSlideshow' : 'photos.startSlideshow',
          )}
        >
          {playing ? '⏸' : '▶'}
        </button>
        <button
          type="button"
          className={btn}
          onClick={() => onSetWallpaper(file)}
          aria-label={t('photos.setAsWallpaper')}
        >
          {t('photos.setAsWallpaper')}
        </button>
      </div>

      <div
        ref={stageRef}
        data-testid="photo-stage"
        className="relative flex-1 min-h-0 overflow-hidden rounded-lg bg-black/90 flex items-center justify-center"
        style={{
          touchAction: 'none',
          cursor: view.zoom > 1 ? (dragging ? 'grabbing' : 'grab') : 'default',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={(e) => {
          const [px, py] = fromCentre(stageRef.current, e.clientX, e.clientY);
          setView((v) => (v.zoom > 1 ? RESET_VIEW : zoomAt(v, 2, px, py)));
        }}
      >
        <img
          key={fileId(file)}
          src={imageUrl(file)}
          alt={file.name}
          draggable={false}
          className="max-w-full max-h-full object-contain select-none"
          style={{
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.zoom}) rotate(${view.rotation}deg)`,
            transition: dragging ? 'none' : 'transform 120ms ease-out',
          }}
        />
      </div>
    </div>
  );
}

export default function PhotosApp() {
  const { t } = useI18n();
  const { theme } = useTheme();
  const { changeWallpaper } = useSettings() || {};
  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [status, setStatus] = useState(null);
  const [viewIndex, setViewIndex] = useState(null);
  // A file id File Manager asked us to show; opened once the list is loaded.
  const [pendingId, setPendingId] = useState(null);
  const thumbRefs = useRef(new Map());
  const lastViewedId = useRef(null);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Metadata only: thumbnails stream from /api/files/[id] as needed.
      const res = await fetch('/api/files?meta=1');
      if (!res.ok) {
        setError({ status: res.status });
        setFiles([]);
        return;
      }
      const data = await res.json();
      setFiles((data.files || []).filter(isImageFile));
    } catch (err) {
      console.warn('Failed to load photos:', err);
      setError({ network: true });
      setFiles([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const initial = takePendingPhoto();
    if (initial) setPendingId(initial);
    loadFiles();

    const onOpenRequest = () => {
      const id = takePendingPhoto();
      if (!id) return;
      setPendingId(id);
      // Reload so a photo uploaded since we opened is in the list.
      loadFiles();
    };
    window.addEventListener(PHOTOS_OPEN_EVENT, onOpenRequest);
    return () => window.removeEventListener(PHOTOS_OPEN_EVENT, onOpenRequest);
  }, [loadFiles]);

  useEffect(() => {
    if (loading || !pendingId) return;
    const index = files.findIndex((f) => fileId(f) === pendingId);
    if (index >= 0) setViewIndex(index);
    setPendingId(null);
  }, [loading, pendingId, files]);

  useEffect(() => {
    if (viewIndex !== null && files[viewIndex]) {
      lastViewedId.current = fileId(files[viewIndex]);
    }
  }, [viewIndex, files]);

  // Back in the gallery, return focus to the photo that was being viewed.
  useEffect(() => {
    if (viewIndex === null && lastViewedId.current) {
      thumbRefs.current.get(lastViewedId.current)?.focus();
    }
  }, [viewIndex]);

  useEffect(() => {
    if (!status) return undefined;
    const timer = setTimeout(() => setStatus(null), 3000);
    return () => clearTimeout(timer);
  }, [status]);

  const setAsWallpaper = async (file) => {
    if (!changeWallpaper) return;
    await changeWallpaper(imageUrl(file));
    setStatus({ key: 'photos.wallpaperUpdated', vars: { name: file.name } });
  };

  const renderBody = () => {
    if (loading && files.length === 0) {
      return (
        <p className={`p-4 text-sm ${theme.app.text_subtle}`}>
          {t('photos.loading')}
        </p>
      );
    }
    if (error) {
      return (
        <p className={`p-4 text-sm ${theme.app.text_subtle}`}>
          {error.network
            ? t('photos.errors.loadNetwork')
            : errorMessage(error.status, t)}
        </p>
      );
    }
    if (files.length === 0) {
      return (
        <p className={`p-4 text-sm ${theme.app.text_subtle}`}>
          {t('photos.empty')}
        </p>
      );
    }
    if (viewIndex !== null && files[viewIndex]) {
      return (
        <Viewer
          files={files}
          index={viewIndex}
          theme={theme}
          t={t}
          onIndexChange={setViewIndex}
          onClose={() => setViewIndex(null)}
          onSetWallpaper={setAsWallpaper}
        />
      );
    }
    return (
      <div className="flex-1 min-h-0 overflow-y-auto">
        <Gallery
          files={files}
          theme={theme}
          t={t}
          onOpen={setViewIndex}
          thumbRefs={thumbRefs}
        />
      </div>
    );
  };

  const statusText = status ? t(status.key, status.vars) : '';

  return (
    <div
      className={`flex flex-col h-full p-3 ${theme.app.bg} ${theme.app.text}`}
    >
      {viewIndex === null && (
        <div className="flex items-center justify-between pb-2">
          <h2 className="text-lg font-semibold">
            {t('photos.title')}
            {files.length > 0 && (
              <span className={`ms-2 text-sm ${theme.app.text_subtle}`}>
                {files.length}
              </span>
            )}
          </h2>
          <button
            type="button"
            onClick={loadFiles}
            className={`px-2 py-1 rounded text-sm ${theme.app.button}`}
            aria-label={t('photos.refresh')}
          >
            🔄
          </button>
        </div>
      )}
      <div
        role="status"
        aria-live="polite"
        className={
          statusText
            ? 'mb-2 px-3 py-1.5 rounded bg-green-600 text-white text-sm'
            : ''
        }
      >
        {statusText}
      </div>
      <div className="flex-1 min-h-0 flex flex-col">{renderBody()}</div>
    </div>
  );
}

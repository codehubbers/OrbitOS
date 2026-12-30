// src/pages/apps/paint.js
// Paint (#88): a canvas drawing app with brush, eraser, shapes, fill bucket,
// colour picker, undo/redo and saving PNGs to the user's files.
//
// The drawing lives in an offscreen "document" canvas. The visible canvas
// only shows it (plus the shape being dragged), so resizing the window never
// loses pixels: the document grows with the window and never shrinks.

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Circle,
  Eraser,
  FilePlus,
  FolderOpen,
  PaintBucket,
  Paintbrush,
  Pipette,
  Redo2,
  Save,
  Slash,
  Square,
  Undo2,
} from 'lucide-react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import {
  createHistory,
  floodFill,
  hexToRgba,
  isOpenableImage,
  rgbToHex,
  toPngName,
} from '@/lib/paint';

const BACKGROUND = '#ffffff';
const DEFAULT_SIZE = { width: 800, height: 600 };
// /api/files accepts 12 MB request bodies; leave room for the JSON wrapper.
const MAX_SAVE_CHARS = 11.5 * 1024 * 1024;

const TOOLS = [
  { id: 'brush', labelKey: 'paint.tools.brush', Icon: Paintbrush },
  { id: 'eraser', labelKey: 'paint.tools.eraser', Icon: Eraser },
  { id: 'line', labelKey: 'paint.tools.line', Icon: Slash },
  { id: 'rect', labelKey: 'paint.tools.rect', Icon: Square },
  { id: 'ellipse', labelKey: 'paint.tools.ellipse', Icon: Circle },
  { id: 'fill', labelKey: 'paint.tools.fill', Icon: PaintBucket },
  { id: 'picker', labelKey: 'paint.tools.picker', Icon: Pipette },
];

const SHAPE_TOOLS = new Set(['line', 'rect', 'ellipse']);

function createCanvas(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);
  }
  return canvas;
}

function drawShape(ctx, tool, a, b) {
  ctx.beginPath();
  if (tool === 'line') {
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  } else if (tool === 'rect') {
    ctx.rect(
      Math.min(a.x, b.x),
      Math.min(a.y, b.y),
      Math.abs(b.x - a.x),
      Math.abs(b.y - a.y),
    );
  } else if (tool === 'ellipse') {
    ctx.ellipse(
      (a.x + b.x) / 2,
      (a.y + b.y) / 2,
      Math.abs(b.x - a.x) / 2,
      Math.abs(b.y - a.y) / 2,
      0,
      0,
      Math.PI * 2,
    );
  }
  ctx.stroke();
}

/** Brush width for a pointer event: pens scale it by pressure. */
function strokeWidth(event, size) {
  if (event.pointerType === 'pen' && event.pressure > 0) {
    return Math.max(1, size * (0.2 + 0.8 * Math.min(1, event.pressure)));
  }
  return size;
}

function describeSaveError(status, t) {
  if (status === 401) return t('paint.errors.signInSave');
  if (status === 413) return t('paint.errors.tooLarge');
  if (status === 503) return t('paint.errors.storageUnavailable');
  return t('paint.errors.saveFailed', { status });
}

export default function Paint() {
  const { t } = useI18n();
  const { theme } = useTheme();
  const app = theme?.app || {};

  const rootRef = useRef(null);
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const bufferRef = useRef(null);
  const historyRef = useRef(null);
  const strokeRef = useRef(null);
  const lastToolRef = useRef('brush');

  const [tool, setTool] = useState('brush');
  const [color, setColor] = useState('#000000');
  const [size, setSize] = useState(5);
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const [fileName, setFileName] = useState('Untitled.png');
  const [file, setFile] = useState(null); // { id, name } once saved/opened
  const [status, setStatus] = useState(null); // { type, text }
  const [saving, setSaving] = useState(false);
  const [openList, setOpenList] = useState(null); // null = closed
  const [openError, setOpenError] = useState(null);

  if (!historyRef.current) historyRef.current = createHistory();

  const bufferCtx = () => bufferRef.current?.getContext('2d') || null;

  const syncHistoryFlags = useCallback(() => {
    setCanUndo(historyRef.current.canUndo());
    setCanRedo(historyRef.current.canRedo());
  }, []);

  /** Grows the document so it is at least width x height. */
  const ensureBufferSize = useCallback((width, height) => {
    const old = bufferRef.current;
    if (old && old.width >= width && old.height >= height) return;
    const next = createCanvas(
      Math.max(old?.width || 0, width),
      Math.max(old?.height || 0, height),
    );
    if (old) next.getContext('2d')?.drawImage(old, 0, 0);
    bufferRef.current = next;
  }, []);

  /** Shows the document, plus an optional shape preview, on screen. */
  const render = useCallback((preview) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (bufferRef.current) ctx.drawImage(bufferRef.current, 0, 0);
    if (preview) preview(ctx);
  }, []);

  const snapshot = useCallback(() => {
    const buffer = bufferRef.current;
    const ctx = buffer?.getContext('2d');
    return ctx ? ctx.getImageData(0, 0, buffer.width, buffer.height) : null;
  }, []);

  const commit = useCallback(() => {
    const snap = snapshot();
    if (!snap) return;
    historyRef.current.push(snap);
    syncHistoryFlags();
  }, [snapshot, syncHistoryFlags]);

  const restore = useCallback(
    (snap) => {
      if (!snap) return;
      ensureBufferSize(snap.width, snap.height);
      const buffer = bufferRef.current;
      const ctx = buffer.getContext('2d');
      if (!ctx) return;
      ctx.fillStyle = BACKGROUND;
      ctx.fillRect(0, 0, buffer.width, buffer.height);
      ctx.putImageData(snap, 0, 0);
      render();
    },
    [ensureBufferSize, render],
  );

  const undo = useCallback(() => {
    restore(historyRef.current.undo());
    syncHistoryFlags();
  }, [restore, syncHistoryFlags]);

  const redo = useCallback(() => {
    restore(historyRef.current.redo());
    syncHistoryFlags();
  }, [restore, syncHistoryFlags]);

  // Set up the document and keep the visible canvas the size of its box.
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return undefined;

    const fit = (width, height) => {
      const w = Math.max(1, Math.floor(width));
      const h = Math.max(1, Math.floor(height));
      ensureBufferSize(w, h);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      render();
    };

    fit(
      container.clientWidth || DEFAULT_SIZE.width,
      container.clientHeight || DEFAULT_SIZE.height,
    );
    historyRef.current.reset(snapshot());
    syncHistoryFlags();

    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver((entries) => {
      const box = entries[0]?.contentRect;
      if (box && box.width > 0 && box.height > 0) fit(box.width, box.height);
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, [ensureBufferSize, render, snapshot, syncHistoryFlags]);

  const selectTool = (id) => {
    if (id !== 'picker') lastToolRef.current = id;
    setTool(id);
  };

  const pointFrom = (event) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const applyStrokeStyle = (ctx, width) => {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = tool === 'eraser' ? BACKGROUND : color;
    ctx.fillStyle = tool === 'eraser' ? BACKGROUND : color;
  };

  const handlePointerDown = (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const ctx = bufferCtx();
    if (!ctx) return;
    // No preventDefault here: the window manager activates windows on the
    // mousedown that follows, and touch-action: none already stops scrolling.
    rootRef.current?.focus({ preventScroll: true });
    const point = pointFrom(event);

    if (tool === 'picker') {
      const [r, g, b] = ctx.getImageData(
        Math.floor(point.x),
        Math.floor(point.y),
        1,
        1,
      ).data;
      setColor(rgbToHex(r, g, b));
      setTool(lastToolRef.current);
      return;
    }

    if (tool === 'fill') {
      const image = snapshot();
      if (image && floodFill(image, point.x, point.y, hexToRgba(color))) {
        ctx.putImageData(image, 0, 0);
        render();
        commit();
      }
      return;
    }

    event.currentTarget.setPointerCapture?.(event.pointerId);
    strokeRef.current = {
      pointerId: event.pointerId,
      start: point,
      last: point,
      current: point,
    };

    if (!SHAPE_TOOLS.has(tool)) {
      // A tap leaves a dot.
      applyStrokeStyle(ctx, strokeWidth(event, size));
      ctx.beginPath();
      ctx.arc(point.x, point.y, ctx.lineWidth / 2, 0, Math.PI * 2);
      ctx.fill();
      render();
    }
  };

  const handlePointerMove = (event) => {
    const stroke = strokeRef.current;
    if (!stroke || stroke.pointerId !== event.pointerId) return;
    const point = pointFrom(event);

    if (SHAPE_TOOLS.has(tool)) {
      stroke.current = point;
      render((ctx) => {
        applyStrokeStyle(ctx, size);
        drawShape(ctx, tool, stroke.start, point);
      });
      return;
    }

    const ctx = bufferCtx();
    if (!ctx) return;
    // Pens and fast mice report several positions per frame.
    const samples = event.nativeEvent?.getCoalescedEvents?.() || [];
    const events = samples.length ? samples : [event];
    events.forEach((sample) => {
      const p = sample === event ? point : pointFrom(sample);
      applyStrokeStyle(ctx, strokeWidth(sample, size));
      ctx.beginPath();
      ctx.moveTo(stroke.last.x, stroke.last.y);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      stroke.last = p;
    });
    render();
  };

  const finishStroke = (event) => {
    const stroke = strokeRef.current;
    if (!stroke || stroke.pointerId !== event.pointerId) return;
    strokeRef.current = null;
    event.currentTarget.releasePointerCapture?.(event.pointerId);

    if (SHAPE_TOOLS.has(tool)) {
      const end = event.type === 'pointercancel' ? null : pointFrom(event);
      if (!end) {
        render();
        return;
      }
      const ctx = bufferCtx();
      applyStrokeStyle(ctx, size);
      drawShape(ctx, tool, stroke.start, end);
    }
    render();
    commit();
  };

  // Undo/redo shortcuts. The handler sits on the app's root element, so it
  // only fires while focus is inside this Paint window.
  const handleKeyDown = (event) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
    const target = event.target;
    if (
      target?.tagName === 'TEXTAREA' ||
      (target?.tagName === 'INPUT' && target.type === 'text')
    ) {
      return; // let text fields undo their own typing
    }
    const key = event.key.toLowerCase();
    if (key === 'z' && !event.shiftKey) {
      event.preventDefault();
      event.stopPropagation();
      undo();
    } else if (key === 'y' || (key === 'z' && event.shiftKey)) {
      event.preventDefault();
      event.stopPropagation();
      redo();
    }
  };

  const newDrawing = () => {
    const buffer = bufferRef.current;
    const ctx = bufferCtx();
    if (!ctx) return;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, buffer.width, buffer.height);
    render();
    commit();
    setFile(null);
    setFileName('Untitled.png');
    setStatus(null);
  };

  const save = async () => {
    const buffer = bufferRef.current;
    if (!buffer || saving) return;
    const name = toPngName(fileName);
    const content = buffer.toDataURL('image/png');
    if (content.length > MAX_SAVE_CHARS) {
      setStatus({ type: 'error', text: t('paint.errors.tooLarge') });
      return;
    }

    // Saving under the same name updates the file; a new name makes a copy.
    const updating = file && file.name === name;
    setSaving(true);
    setStatus(null);
    try {
      const res = await fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          updating
            ? { id: file.id, content, mimeType: 'image/png' }
            : { name, content, mimeType: 'image/png' },
        ),
      });
      if (!res.ok) {
        setStatus({ type: 'error', text: describeSaveError(res.status, t) });
        return;
      }
      const data = await res.json().catch(() => ({}));
      const id = data?.file?._id || file?.id;
      setFile(id ? { id, name } : null);
      setFileName(name);
      setStatus({ type: 'success', text: t('paint.saved', { name }) });
    } catch (error) {
      setStatus({ type: 'error', text: t('paint.errors.saveNetwork') });
    } finally {
      setSaving(false);
    }
  };

  const toggleOpen = async () => {
    if (openList) {
      setOpenList(null);
      return;
    }
    setOpenList([]);
    setOpenError(null);
    try {
      const res = await fetch('/api/files?meta=1');
      if (!res.ok) {
        setOpenError(
          res.status === 401
            ? t('paint.errors.signInOpen')
            : t('paint.errors.loadFailed', { status: res.status }),
        );
        return;
      }
      const data = await res.json();
      setOpenList((data.files || []).filter(isOpenableImage));
    } catch {
      setOpenError(t('paint.errors.loadNetwork'));
    }
  };

  const openImage = (entry) => {
    const img = new Image();
    img.onload = () => {
      const canvas = canvasRef.current;
      bufferRef.current = createCanvas(
        Math.max(img.naturalWidth, canvas?.width || 1),
        Math.max(img.naturalHeight, canvas?.height || 1),
      );
      bufferCtx()?.drawImage(img, 0, 0);
      render();
      commit();
      setFile({ id: entry._id, name: entry.name });
      setFileName(entry.name);
      setOpenList(null);
      setStatus({
        type: 'success',
        text: t('paint.opened', { name: entry.name }),
      });
    };
    img.onerror = () => {
      setOpenError(t('paint.errors.openFailed', { name: entry.name }));
    };
    img.src = `/api/files/${entry._id}`;
  };

  const toolbarButton = (active) =>
    `p-1.5 rounded-md transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:opacity-40 disabled:cursor-not-allowed ${
      active ? app.toolbar_button_active || '' : app.toolbarButton || ''
    }`;

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className={`flex flex-col h-full outline-none ${app.bg || ''} ${app.text || ''}`}
    >
      <div
        role="toolbar"
        aria-label={t('paint.toolbarLabel')}
        className={`flex flex-wrap items-center gap-1 px-2 py-1.5 ${app.toolbar || ''}`}
      >
        <button
          type="button"
          onClick={newDrawing}
          className={toolbarButton(false)}
          aria-label={t('paint.newDrawing')}
          title={t('paint.newDrawing')}
        >
          <FilePlus size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={toggleOpen}
          className={toolbarButton(Boolean(openList))}
          aria-label={t('paint.openImage')}
          aria-expanded={Boolean(openList)}
          title={t('paint.openImage')}
        >
          <FolderOpen size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className={toolbarButton(false)}
          aria-label={t('paint.saveAsPng')}
          title={t('paint.saveAsPng')}
        >
          <Save size={18} aria-hidden="true" />
        </button>
        <input
          type="text"
          value={fileName}
          onChange={(e) => setFileName(e.target.value)}
          aria-label={t('paint.fileName')}
          className={`w-32 px-2 py-1 text-sm rounded border ${app.input || ''}`}
        />

        <span className="mx-1 h-6 w-px bg-current opacity-20" aria-hidden />

        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          className={toolbarButton(false)}
          aria-label={t('paint.undo')}
          title={t('paint.undoTitle')}
        >
          <Undo2 size={18} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          className={toolbarButton(false)}
          aria-label={t('paint.redo')}
          title={t('paint.redoTitle')}
        >
          <Redo2 size={18} aria-hidden="true" />
        </button>

        <span className="mx-1 h-6 w-px bg-current opacity-20" aria-hidden />

        {TOOLS.map(({ id, labelKey, Icon }) => {
          const label = t(labelKey);
          return (
            <button
              key={id}
              type="button"
              onClick={() => selectTool(id)}
              className={toolbarButton(tool === id)}
              aria-label={label}
              aria-pressed={tool === id}
              title={label}
            >
              <Icon size={18} aria-hidden="true" />
            </button>
          );
        })}

        <span className="mx-1 h-6 w-px bg-current opacity-20" aria-hidden />

        <input
          type="color"
          value={color}
          onChange={(e) => setColor(e.target.value)}
          aria-label={t('paint.colour')}
          className="h-7 w-8 cursor-pointer rounded border-0 bg-transparent p-0"
        />
        <label className="flex items-center gap-1 text-xs">
          <span className={app.text_subtle || ''}>{t('paint.size')}</span>
          <input
            type="range"
            min={1}
            max={50}
            value={size}
            onChange={(e) => setSize(Number(e.target.value))}
            aria-label={t('paint.brushSize')}
            aria-valuetext={t('paint.brushSizeValue', { size })}
            className="w-24 accent-blue-500"
          />
          <span className="w-6 tabular-nums">{size}</span>
        </label>
      </div>

      {openList && (
        <div
          className={`px-2 py-2 max-h-40 overflow-y-auto text-sm border-b ${app.dropdown_bg || ''}`}
        >
          {openError ? (
            <p role="alert" className="text-red-500">
              {openError}
            </p>
          ) : openList.length === 0 ? (
            <p className={app.text_subtle || ''}>{t('paint.noImages')}</p>
          ) : (
            <ul aria-label={t('paint.imagesListLabel')}>
              {openList.map((entry) => (
                <li key={entry._id}>
                  <button
                    type="button"
                    onClick={() => openImage(entry)}
                    className={`w-full text-start px-2 py-1 rounded ${app.dropdown_item_hover || ''}`}
                  >
                    <span dir="auto">{entry.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div
        ref={containerRef}
        className="relative flex-1 min-h-0 overflow-hidden bg-gray-400/30"
      >
        <canvas
          ref={canvasRef}
          role="img"
          aria-label={t('paint.canvasLabel')}
          className="absolute inset-0 block cursor-crosshair select-none"
          style={{ touchAction: 'none' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishStroke}
          onPointerCancel={finishStroke}
        />
      </div>

      <div
        role="status"
        aria-live="polite"
        className={`px-3 py-1 text-xs min-h-[1.5rem] ${
          status?.type === 'error' ? 'text-red-500' : app.text_subtle || ''
        }`}
      >
        {status?.text}
      </div>
    </div>
  );
}

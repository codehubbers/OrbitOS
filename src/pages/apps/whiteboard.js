import { useRef, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

const COLORS = [
  '#2563eb',
  '#dc2626',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#0f172a',
];

export default function WhiteboardApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [tool, setTool] = useState('rect'); // 'rect' | 'ellipse' | 'line' | 'note'
  const [color, setColor] = useState('#2563eb');
  const [items, setItems] = useState([]);
  const [redoStack, setRedoStack] = useState([]);
  const [draft, setDraft] = useState(null);
  const [noteText, setNoteText] = useState('Idea');

  const svgRef = useRef(null);

  const getPoint = (event) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: Math.round((Number(event.clientX) || 0) - (rect.left || 0)),
      y: Math.round((Number(event.clientY) || 0) - (rect.top || 0)),
    };
  };

  const handlePointerDown = (event) => {
    const pt = getPoint(event);
    if (tool === 'note') {
      const next = {
        id: `wb_${Date.now()}`,
        type: 'note',
        x: pt.x,
        y: pt.y,
        text: noteText.trim() || 'Note',
        color,
      };
      setItems((prev) => [...prev, next]);
      setRedoStack([]);
      return;
    }
    setDraft({
      id: `wb_${Date.now()}`,
      type: tool,
      x1: pt.x,
      y1: pt.y,
      x2: pt.x,
      y2: pt.y,
      color,
    });
  };

  const handlePointerMove = (event) => {
    if (!draft) return;
    const pt = getPoint(event);
    setDraft((prev) => (prev ? { ...prev, x2: pt.x, y2: pt.y } : null));
  };

  const handlePointerUp = () => {
    if (!draft) return;
    setItems((prev) => [...prev, draft]);
    setRedoStack([]);
    setDraft(null);
  };

  const handleUndo = () => {
    if (items.length === 0) return;
    const last = items[items.length - 1];
    setItems((prev) => prev.slice(0, -1));
    setRedoStack((prev) => [last, ...prev]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const [next, ...rest] = redoStack;
    setItems((prev) => [...prev, next]);
    setRedoStack(rest);
  };

  const handleClear = () => {
    setItems([]);
    setRedoStack([]);
  };

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    try {
      const serialized = new XMLSerializer().serializeToString(svgRef.current);
      const blob = new Blob([serialized], { type: 'image/svg+xml' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'whiteboard.svg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  };

  const allShapes = draft ? [...items, draft] : items;

  const renderShape = (s) => {
    if (s.type === 'rect') {
      const x = Math.min(s.x1, s.x2);
      const y = Math.min(s.y1, s.y2);
      const w = Math.max(2, Math.abs(s.x2 - s.x1));
      const h = Math.max(2, Math.abs(s.y2 - s.y1));
      return (
        <rect
          key={s.id}
          x={x}
          y={y}
          width={w}
          height={h}
          rx={6}
          fill={s.color}
          fillOpacity="0.12"
          stroke={s.color}
          strokeWidth="2.5"
        />
      );
    }
    if (s.type === 'ellipse') {
      const cx = (s.x1 + s.x2) / 2;
      const cy = (s.y1 + s.y2) / 2;
      const rx = Math.max(2, Math.abs(s.x2 - s.x1) / 2);
      const ry = Math.max(2, Math.abs(s.y2 - s.y1) / 2);
      return (
        <ellipse
          key={s.id}
          cx={cx}
          cy={cy}
          rx={rx}
          ry={ry}
          fill={s.color}
          fillOpacity="0.12"
          stroke={s.color}
          strokeWidth="2.5"
        />
      );
    }
    if (s.type === 'line') {
      return (
        <line
          key={s.id}
          x1={s.x1}
          y1={s.y1}
          x2={s.x2}
          y2={s.y2}
          stroke={s.color}
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      );
    }
    if (s.type === 'note') {
      return (
        <g key={s.id}>
          <rect
            x={s.x}
            y={s.y - 20}
            width={Math.max(80, s.text.length * 8 + 20)}
            height={30}
            rx={6}
            fill={s.color}
            fillOpacity="0.18"
            stroke={s.color}
            strokeWidth="1.5"
          />
          <text
            x={s.x + 10}
            y={s.y}
            fill={s.color}
            fontSize="13"
            fontFamily="sans-serif"
          >
            {s.text}
          </text>
        </g>
      );
    }
    return null;
  };

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${appTheme.toolbar}`}
      >
        <div className="flex flex-wrap items-center gap-1">
          {[
            { id: 'rect', label: 'Box' },
            { id: 'ellipse', label: 'Circle' },
            { id: 'line', label: 'Line' },
            { id: 'note', label: 'Text' },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                tool === t.id
                  ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                  : appTheme.toolbarButton
              }`}
            >
              {t.label}
            </button>
          ))}
          {tool === 'note' && (
            <input
              type="text"
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              aria-label="Label text"
              className={`ml-1 w-28 rounded border px-2 py-0.5 text-xs ${appTheme.input}`}
            />
          )}
          <div className="ml-2 flex items-center gap-1">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Select color ${c}`}
                onClick={() => setColor(c)}
                className={`h-4 w-4 rounded-full border ${
                  color === c ? 'ring-2 ring-blue-500' : ''
                }`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1 text-xs">
          <button
            type="button"
            disabled={items.length === 0}
            onClick={handleUndo}
            className={`rounded px-2 py-1 disabled:opacity-40 ${appTheme.button}`}
          >
            Undo
          </button>
          <button
            type="button"
            disabled={redoStack.length === 0}
            onClick={handleRedo}
            className={`rounded px-2 py-1 disabled:opacity-40 ${appTheme.button}`}
          >
            Redo
          </button>
          <button
            type="button"
            onClick={handleClear}
            className={`rounded px-2 py-1 ${appTheme.button}`}
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleExportSvg}
            className={`rounded px-2 py-1 ${appTheme.button}`}
          >
            Export SVG
          </button>
        </div>
      </div>

      <div className="relative flex-1 overflow-hidden bg-white">
        <svg
          ref={svgRef}
          aria-label="Whiteboard canvas"
          className="h-full w-full cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
        >
          {allShapes.map(renderShape)}
        </svg>
      </div>
    </div>
  );
}

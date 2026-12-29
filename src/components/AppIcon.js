// src/components/AppIcon.js
import { useState, useRef, useEffect } from 'react';
import { useApp } from '@/context/AppContext';
import { useContextMenu } from '@/context/ContextMenuContext';
import { useI18n } from '@/context/I18nContext';
import { useNotification } from '@/system/services/NotificationRegistry';
import {
  CELL_SIZE,
  GRID_MARGIN,
  TASKBAR_HEIGHT,
  cellToPixels,
  pixelsToCell,
} from '@/lib/desktopLayout';

export const HOLD_TO_DRAG_MS = 300;

export default function AppIcon({ app, cell, grid, onMove }) {
  const { state, dispatch } = useApp();
  const { openMenu } = useContextMenu();
  const { t } = useI18n();
  const { showNotification } = useNotification();
  const home = cellToPixels(cell);
  // While dragging, the icon follows the pointer; otherwise it sits on its
  // cell. `drag` is null when the icon isn't being dragged.
  const [drag, setDrag] = useState(null); // { x, y, target }
  const [clickCount, setClickCount] = useState(0);
  const [wasDragged, setWasDragged] = useState(false);
  const pointer = useRef(null); // { id, offsetX, offsetY, timer, active }
  const clickTimer = useRef(null);

  useEffect(
    () => () => {
      clearTimeout(clickTimer.current);
      clearTimeout(pointer.current?.timer);
    },
    [],
  );

  const openApp = () => {
    dispatch({ type: 'OPEN_APP', payload: app });
  };

  // Right-click menu (#94). Keyboard users reach it with Shift+F10 or the
  // context-menu key: there is no keydown handler for those, the browser
  // fires `contextmenu` on the focused icon.
  const handleContextMenu = (e) => {
    const isOpen = state.openApps.some((open) => open.id === app.id);
    openMenu(
      e,
      [
        { label: t('desktop.openApp'), onClick: openApp },
        {
          label: t('desktop.closeApp'),
          disabled: !isOpen,
          onClick: () => dispatch({ type: 'CLOSE_APP', payload: app.id }),
        },
      ],
      { label: app.name },
    );
  };

  const handleClick = () => {
    if (drag || wasDragged) return;

    const newCount = clickCount + 1;
    setClickCount(newCount);

    if (clickTimer.current) {
      clearTimeout(clickTimer.current);
    }

    clickTimer.current = setTimeout(() => {
      if (newCount === 1) {
        showNotification(
          'Double-click to open • Hold 0.3s to drag',
          'info',
          5000,
          { history: false },
        );
      } else if (newCount >= 2) {
        openApp();
      }
      setClickCount(0);
    }, 300);
  };

  const handlePointerDown = (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    setWasDragged(false);
    // Capture the pointer so a fast drag can't "lose" the icon when the
    // cursor outruns it.
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Not an active pointer (synthetic events): drag without capture.
    }
    const state = {
      id: e.pointerId,
      offsetX: e.clientX - home.x,
      offsetY: e.clientY - home.y,
      active: false,
    };
    // Hold for 0.3s to pick the icon up, so clicks never move it.
    state.timer = setTimeout(() => {
      state.active = true;
      setWasDragged(true);
      setDrag({ x: home.x, y: home.y, target: cell });
    }, HOLD_TO_DRAG_MS);
    pointer.current = state;
  };

  const handlePointerMove = (e) => {
    const state = pointer.current;
    if (!state?.active || e.pointerId !== state.id) return;
    const x = e.clientX - state.offsetX;
    const y = e.clientY - state.offsetY;
    setDrag({ x, y, target: pixelsToCell(x, y, grid) });
  };

  const endPointer = (e, cancelled = false) => {
    const state = pointer.current;
    if (!state || e.pointerId !== state.id) return;
    clearTimeout(state.timer);
    pointer.current = null;
    if (!state.active) return;

    // Outside the grid (or a cancelled pointer) puts the icon back.
    const target = cancelled ? null : drag?.target;
    setDrag(null);
    if (target) onMove?.(app.id, target);
    // Swallow the click that follows the drop.
    setTimeout(() => setWasDragged(false), 100);
  };

  const isInvalidArea = drag !== null && drag.target === null;
  const shown = drag ? { x: drag.x, y: drag.y } : home;

  // icon is optional for store packages (orbit.schema.json).
  const isImagePath = typeof app.icon === 'string' && app.icon.startsWith('/');

  return (
    <>
      {/* Grid overlay while dragging: the cell the icon will land in is
          highlighted; outside the grid the edges flash red and the drop
          is cancelled. */}
      {drag && (
        <div
          className="fixed inset-0 pointer-events-none z-10"
          data-testid="icon-grid-overlay"
        >
          {Array.from({ length: grid.rows }, (_, row) =>
            Array.from({ length: grid.cols }, (_, col) => {
              const isTarget =
                drag.target?.col === col && drag.target?.row === row;
              return (
                <div
                  key={`${row}-${col}`}
                  className={`absolute border-2 border-dashed rounded-lg ${
                    isTarget ? 'border-white bg-white/20' : 'border-white/40'
                  }`}
                  style={{
                    left: GRID_MARGIN + col * CELL_SIZE,
                    top: GRID_MARGIN + row * CELL_SIZE,
                    width: CELL_SIZE,
                    height: CELL_SIZE,
                  }}
                />
              );
            }),
          )}
          {isInvalidArea && (
            <>
              <div className="absolute inset-0 border-4 border-red-500 animate-pulse opacity-30" />
              <div
                className="absolute bg-red-500/20 animate-pulse"
                style={{ left: 0, top: 0, width: GRID_MARGIN, height: '100%' }}
              />
              <div
                className="absolute bg-red-500/20 animate-pulse"
                style={{ right: 0, top: 0, width: GRID_MARGIN, height: '100%' }}
              />
              <div
                className="absolute bg-red-500/20 animate-pulse"
                style={{ left: 0, top: 0, width: '100%', height: GRID_MARGIN }}
              />
              <div
                className="absolute bg-red-500/20 animate-pulse"
                style={{
                  left: 0,
                  bottom: TASKBAR_HEIGHT,
                  width: '100%',
                  height: GRID_MARGIN,
                }}
              />
            </>
          )}
        </div>
      )}

      <div
        data-testid={`desktop-icon-${app.id}`}
        data-col={cell.col}
        data-row={cell.row}
        className={`absolute flex flex-col items-center p-2 rounded-lg w-28 text-center cursor-pointer group touch-none select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-white ${
          drag ? 'z-50 scale-110' : 'z-10'
        } ${isInvalidArea ? 'animate-pulse' : ''}`}
        style={{
          top: shown.y,
          left: shown.x,
          transition: drag ? 'none' : 'all 0.2s ease',
          filter: isInvalidArea
            ? 'hue-rotate(0deg) saturate(2) brightness(1.5)'
            : 'none',
        }}
        // A focusable button for assistive tech: Enter or Space opens the app,
        // Shift+F10 / the context-menu key opens its menu.
        role="button"
        aria-label={app.name}
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault(); // Space would scroll the page
          openApp();
        }}
        onContextMenu={handleContextMenu}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(e) => endPointer(e)}
        onPointerCancel={(e) => endPointer(e, true)}
      >
        {/* Icon container with a modern shadow and hover effect. Image icons
            (the built-in SVG set in /icons/apps) bring their own tile, so
            they fill the slot; emoji icons from third-party apps keep the
            translucent box behind them. */}
        <div
          className={`relative w-16 h-16 transition-transform duration-150 group-hover:scale-110 ${
            isImagePath ? '' : 'p-1 rounded-xl bg-white/20 shadow-lg'
          }`}
        >
          {isImagePath ? (
            <img
              src={app.icon}
              alt=""
              draggable={false}
              className="w-full h-full object-contain drop-shadow-lg"
            />
          ) : (
            <span className="text-5xl flex items-center justify-center h-full">
              {app.icon || '📱'}
            </span>
          )}
          {/* Shortcut indicator */}
          <div className="absolute -bottom-1 -start-1 w-4 h-4 bg-white rounded-full border border-gray-300 flex items-center justify-center">
            <svg
              className="w-2.5 h-2.5 text-gray-600"
              fill="currentColor"
              viewBox="0 0 20 20"
            >
              <path
                fillRule="evenodd"
                d="M12.586 4.586a2 2 0 112.828 2.828l-3 3a2 2 0 01-2.828 0 1 1 0 00-1.414 1.414 4 4 0 005.656 0l3-3a4 4 0 00-5.656-5.656l-1.5 1.5a1 1 0 101.414 1.414l1.5-1.5zm-5 5a2 2 0 012.828 0 1 1 0 101.414-1.414 4 4 0 00-5.656 0l-3 3a4 4 0 105.656 5.656l1.5-1.5a1 1 0 10-1.414-1.414l-1.5 1.5a2 2 0 11-2.828-2.828l3-3z"
                clipRule="evenodd"
              />
            </svg>
          </div>
        </div>

        {/* Clean text with a drop shadow to make it readable on any wallpaper */}
        <span
          className="text-white text-sm font-medium mt-2"
          style={{ textShadow: '0px 1px 4px rgba(0,0,0,0.7)' }}
        >
          {app.name}
        </span>
      </div>
    </>
  );
}

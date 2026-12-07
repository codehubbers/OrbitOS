// Desktop icon layout (#93): grid maths, persistence, re-flow and dragging.
import React from 'react';
import { act, fireEvent, render, renderHook } from '@testing-library/react';
import {
  CELL_SIZE,
  GRID_MARGIN,
  autoArrange,
  cellToPixels,
  gridForViewport,
  moveIcon,
  pixelsToCell,
  resolveLayout,
  sanitizeLayout,
  sortByName,
} from '@/lib/desktopLayout';
import useDesktopLayout, {
  LAYOUT_SAVE_DEBOUNCE_MS,
  LAYOUT_STORAGE_PREFIX,
} from '@/hooks/useDesktopLayout';
import AppIcon, { HOLD_TO_DRAG_MS } from '@/components/AppIcon';
import preferencesHandler from '@/pages/api/users/preferences';

let mockAuth = { user: null, isLoading: false };
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));
const mockDispatch = jest.fn();
jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: mockDispatch }),
}));
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: jest.fn() }),
}));
jest.mock('@/context/ContextMenuContext', () => ({
  useContextMenu: () => ({ openMenu: jest.fn() }),
}));
jest.mock('@/context/I18nContext', () => ({
  useI18n: () => ({ t: (key) => key }),
}));
jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  verifyToken: jest.fn().mockResolvedValue({ _id: 'user-1' }),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findByIdAndUpdate: jest.fn() },
}));

// jsdom has no PointerEvent, so fireEvent.pointerX would drop clientX,
// button and pointerId. A MouseEvent with a pointerId is close enough.
if (typeof window.PointerEvent === 'undefined') {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 0;
    }
  };
}

const APPS = [
  { id: 'notes', name: 'Notes', icon: '/icons/apps/notes.svg' },
  { id: 'browser', name: 'Browser', icon: '/icons/apps/browser.svg' },
  { id: 'calculator', name: 'calculator', icon: '/icons/apps/calc.svg' },
  { id: 'weather', name: 'Weather', icon: '/icons/apps/weather.svg' },
];
const IDS = APPS.map((a) => a.id);
const cellsOf = (layout) =>
  Object.values(layout).map(({ col, row }) => `${col}:${row}`);

describe('grid maths', () => {
  it('fits columns and rows to the viewport, minus margins and taskbar', () => {
    // 1280 - 60 = 1220 / 150 = 8 cols; 800 - 64 - 60 = 676 / 150 = 4 rows
    expect(gridForViewport(1280, 800)).toEqual({ cols: 8, rows: 4 });
    // Never zero, even for a tiny window.
    expect(gridForViewport(100, 100)).toEqual({ cols: 1, rows: 1 });
  });

  it('converts cells to pixels and snaps pixels to the nearest cell', () => {
    expect(cellToPixels({ col: 2, row: 1 })).toEqual({
      x: GRID_MARGIN + 2 * CELL_SIZE,
      y: GRID_MARGIN + CELL_SIZE,
    });
    const grid = { cols: 4, rows: 3 };
    expect(pixelsToCell(GRID_MARGIN + 2 * CELL_SIZE + 60, 40, grid)).toEqual({
      col: 2,
      row: 0,
    });
    // Outside the grid: no cell, so the drop is cancelled.
    expect(pixelsToCell(-200, 40, grid)).toBeNull();
    expect(pixelsToCell(40, GRID_MARGIN + 5 * CELL_SIZE, grid)).toBeNull();
  });
});

describe('sanitizeLayout', () => {
  it('keeps valid cells and drops bad ids, bad cells and duplicates', () => {
    const raw = JSON.parse(
      JSON.stringify({
        notes: { col: 0, row: 0 },
        browser: { col: 0, row: 0 }, // same cell as notes
        weather: { col: 1.5, row: 0 },
        calculator: { col: -1, row: 0 },
        'bad.id': { col: 2, row: 0 },
        monitor: { col: 5000, row: 0 },
        music: { col: 3, row: 2, extra: 'dropped' },
      }),
    );
    expect(sanitizeLayout(raw)).toEqual({
      notes: { col: 0, row: 0 },
      music: { col: 3, row: 2 },
    });
    expect(
      sanitizeLayout(JSON.parse('{"__proto__":{"col":0,"row":0}}')),
    ).toEqual({});
  });

  it('rejects anything that is not a plain object', () => {
    expect(sanitizeLayout(null)).toBeNull();
    expect(sanitizeLayout([])).toBeNull();
    expect(sanitizeLayout('x')).toBeNull();
  });
});

describe('resolveLayout', () => {
  const grid = { cols: 3, rows: 2 };

  it('places unsaved icons top to bottom, then left to right', () => {
    expect(resolveLayout({}, IDS, grid)).toEqual({
      notes: { col: 0, row: 0 },
      browser: { col: 0, row: 1 },
      calculator: { col: 1, row: 0 },
      weather: { col: 1, row: 1 },
    });
  });

  it('keeps saved cells and fills the gaps around them', () => {
    const layout = resolveLayout({ weather: { col: 0, row: 0 } }, IDS, grid);
    expect(layout.weather).toEqual({ col: 0, row: 0 });
    expect(layout.notes).toEqual({ col: 0, row: 1 });
    expect(new Set(cellsOf(layout)).size).toBe(IDS.length);
  });

  it('re-flows icons that no longer fit into free cells', () => {
    const saved = { notes: { col: 7, row: 5 }, browser: { col: 0, row: 0 } };
    const layout = resolveLayout(saved, IDS, grid);
    expect(layout.browser).toEqual({ col: 0, row: 0 });
    expect(layout.notes.col).toBeLessThan(grid.cols);
    expect(layout.notes.row).toBeLessThan(grid.rows);
    expect(new Set(cellsOf(layout)).size).toBe(IDS.length);
  });

  it('never overlaps icons, even when the grid is too small for all of them', () => {
    const layout = resolveLayout({}, IDS, { cols: 1, rows: 1 });
    expect(new Set(cellsOf(layout)).size).toBe(IDS.length);
  });
});

describe('moveIcon, sortByName and autoArrange', () => {
  const layout = {
    notes: { col: 0, row: 0 },
    browser: { col: 0, row: 1 },
    weather: { col: 2, row: 1 },
  };

  it('moves into an empty cell', () => {
    expect(moveIcon(layout, 'notes', { col: 1, row: 0 }).notes).toEqual({
      col: 1,
      row: 0,
    });
  });

  it('swaps with the icon already in the target cell', () => {
    const next = moveIcon(layout, 'notes', { col: 2, row: 1 });
    expect(next.notes).toEqual({ col: 2, row: 1 });
    expect(next.weather).toEqual({ col: 0, row: 0 });
  });

  it('sorts by name, case-insensitively', () => {
    expect(sortByName(APPS, { cols: 3, rows: 2 })).toEqual({
      browser: { col: 0, row: 0 },
      calculator: { col: 0, row: 1 },
      notes: { col: 1, row: 0 },
      weather: { col: 1, row: 1 },
    });
  });

  it('auto-arrange closes gaps and keeps the order', () => {
    expect(autoArrange(layout, { cols: 3, rows: 2 })).toEqual({
      notes: { col: 0, row: 0 },
      browser: { col: 0, row: 1 },
      weather: { col: 1, row: 0 },
    });
  });
});

describe('useDesktopLayout', () => {
  const setViewport = (width, height) => {
    window.innerWidth = width;
    window.innerHeight = height;
  };

  beforeEach(() => {
    jest.useFakeTimers();
    jest
      .spyOn(window, 'requestAnimationFrame')
      .mockImplementation((cb) => setTimeout(cb, 0));
    jest
      .spyOn(window, 'cancelAnimationFrame')
      .mockImplementation((id) => clearTimeout(id));
    global.fetch = jest.fn().mockResolvedValue({ ok: true });
    localStorage.clear();
    setViewport(1280, 800); // 8 x 4
    mockAuth = { user: { _id: 'user-1', preferences: {} }, isLoading: false };
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  const mount = () => {
    const hook = renderHook(() => useDesktopLayout(APPS));
    act(() => jest.runOnlyPendingTimers());
    return hook;
  };

  it('has no layout until it has measured the window (no hydration mismatch)', () => {
    const { result } = renderHook(() => useDesktopLayout(APPS));
    expect(result.current.layout).toBeNull();
    act(() => jest.runOnlyPendingTimers());
    expect(result.current.layout).not.toBeNull();
  });

  it('saves a move once, debounced, with only the desktopIcons key', () => {
    const { result } = mount();
    act(() => result.current.move('notes', { col: 5, row: 2 }));
    act(() => result.current.move('notes', { col: 6, row: 2 }));
    expect(fetch).not.toHaveBeenCalled();

    act(() => jest.advanceTimersByTime(LAYOUT_SAVE_DEBOUNCE_MS));
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe('/api/users/preferences');
    const body = JSON.parse(init.body);
    expect(Object.keys(body.preferences)).toEqual(['desktopIcons']);
    expect(body.preferences.desktopIcons.notes).toEqual({ col: 6, row: 2 });
    // The other icons are pinned where they were: browser doesn't slide
    // up into the cell notes left.
    expect(body.preferences.desktopIcons.browser).toEqual({ col: 0, row: 1 });
  });

  it('restores the saved layout from preferences after a reload or re-login', () => {
    mockAuth = {
      user: {
        _id: 'user-1',
        preferences: { desktopIcons: { weather: { col: 4, row: 3 } } },
      },
      isLoading: false,
    };
    const { result } = mount();
    expect(result.current.layout.weather).toEqual({ col: 4, row: 3 });
  });

  it('keeps a guest layout in localStorage and never calls the API', () => {
    mockAuth = { user: null, isLoading: false };
    const first = mount();
    act(() => first.result.current.move('browser', { col: 3, row: 3 }));
    act(() => jest.advanceTimersByTime(LAYOUT_SAVE_DEBOUNCE_MS));
    expect(fetch).not.toHaveBeenCalled();
    expect(
      JSON.parse(localStorage.getItem(`${LAYOUT_STORAGE_PREFIX}guest`)).browser,
    ).toEqual({ col: 3, row: 3 });
    first.unmount();

    const second = mount();
    expect(second.result.current.layout.browser).toEqual({ col: 3, row: 3 });
  });

  it('re-flows on a small window and restores positions when it grows', () => {
    mockAuth = {
      user: {
        _id: 'user-1',
        preferences: { desktopIcons: { notes: { col: 7, row: 3 } } },
      },
      isLoading: false,
    };
    const { result } = mount();
    expect(result.current.layout.notes).toEqual({ col: 7, row: 3 });

    setViewport(500, 500); // 2 x 2
    act(() => {
      window.dispatchEvent(new Event('resize'));
      jest.runOnlyPendingTimers();
    });
    const small = result.current.layout;
    expect(small.notes.col).toBeLessThan(2);
    expect(small.notes.row).toBeLessThan(2);
    expect(fetch).not.toHaveBeenCalled(); // re-flow alone doesn't save

    setViewport(1280, 800);
    act(() => {
      window.dispatchEvent(new Event('resize'));
      jest.runOnlyPendingTimers();
    });
    expect(result.current.layout.notes).toEqual({ col: 7, row: 3 });
  });

  it('sort by name and auto-arrange replace the layout and save it', () => {
    const { result } = mount();
    act(() => result.current.sortByName());
    expect(result.current.layout.browser).toEqual({ col: 0, row: 0 });
    expect(result.current.layout.weather).toEqual({ col: 0, row: 3 });

    act(() => result.current.move('browser', { col: 5, row: 0 }));
    act(() => result.current.autoArrange());
    expect(result.current.layout.calculator).toEqual({ col: 0, row: 0 });
    act(() => jest.advanceTimersByTime(LAYOUT_SAVE_DEBOUNCE_MS));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});

describe('AppIcon dragging', () => {
  const grid = { cols: 4, rows: 3 };
  const app = APPS[0];

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const renderIcon = (onMove) =>
    render(
      <AppIcon
        app={app}
        cell={{ col: 0, row: 0 }}
        grid={grid}
        onMove={onMove}
      />,
    );

  const pointer = (type, el, x, y) =>
    fireEvent[type](el, { pointerId: 1, button: 0, clientX: x, clientY: y });

  it('drops on the cell under the pointer after a hold', () => {
    const onMove = jest.fn();
    const { getByTestId } = renderIcon(onMove);
    const icon = getByTestId('desktop-icon-notes');

    pointer('pointerDown', icon, 40, 40);
    act(() => jest.advanceTimersByTime(HOLD_TO_DRAG_MS));
    pointer('pointerMove', icon, 40 + 2 * CELL_SIZE, 40 + CELL_SIZE);
    expect(getByTestId('icon-grid-overlay')).toBeTruthy();
    pointer('pointerUp', icon, 40 + 2 * CELL_SIZE, 40 + CELL_SIZE);

    expect(onMove).toHaveBeenCalledWith('notes', { col: 2, row: 1 });
  });

  it('does not move on a quick click', () => {
    const onMove = jest.fn();
    const { getByTestId } = renderIcon(onMove);
    const icon = getByTestId('desktop-icon-notes');
    pointer('pointerDown', icon, 40, 40);
    pointer('pointerMove', icon, 300, 300);
    pointer('pointerUp', icon, 300, 300);
    act(() => jest.advanceTimersByTime(HOLD_TO_DRAG_MS));
    expect(onMove).not.toHaveBeenCalled();
  });

  it('puts the icon back when dropped outside the grid', () => {
    const onMove = jest.fn();
    const { getByTestId } = renderIcon(onMove);
    const icon = getByTestId('desktop-icon-notes');
    pointer('pointerDown', icon, 40, 40);
    act(() => jest.advanceTimersByTime(HOLD_TO_DRAG_MS));
    pointer('pointerMove', icon, 40 + 10 * CELL_SIZE, 40);
    pointer('pointerUp', icon, 40 + 10 * CELL_SIZE, 40);
    expect(onMove).not.toHaveBeenCalled();
    expect(icon.style.left).toBe(`${GRID_MARGIN}px`);
  });
});

describe('PUT /api/users/preferences with desktopIcons', () => {
  const res = () => ({
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  });
  const put = (preferences) => ({
    method: 'PUT',
    body: { preferences },
    headers: {},
  });

  beforeEach(() => jest.clearAllMocks());

  it('stores a cleaned layout', async () => {
    const User = jest.requireMock('@/models/User').default;
    await preferencesHandler(
      put({
        desktopIcons: {
          notes: { col: 1, row: 2 },
          browser: { col: 1, row: 2 },
          'x.y': { col: 0, row: 0 },
        },
      }),
      res(),
    );
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith('user-1', {
      $set: { 'preferences.desktopIcons': { notes: { col: 1, row: 2 } } },
    });
  });

  it('rejects a layout that is not an object', async () => {
    const User = jest.requireMock('@/models/User').default;
    const r = res();
    await preferencesHandler(put({ desktopIcons: [1, 2] }), r);
    expect(r.status).toHaveBeenCalledWith(400);
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});

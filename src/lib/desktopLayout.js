// Desktop icon layout (#93): pure helpers for the icon grid.
//
// A layout is `{ [appId]: { col, row } }`. What the user arranged (and what
// gets saved) can contain cells that don't fit the current window; the
// layout that is actually shown is resolved from it for the current grid,
// so shrinking the window re-flows icons and growing it back restores them.

/** Size of one grid cell in px (icon + label + spacing). */
export const CELL_SIZE = 150;
/** Gap between the screen edge and the first cell. */
export const GRID_MARGIN = 30;
/** Height of the taskbar, which icons must stay clear of. */
export const TASKBAR_HEIGHT = 64;
/** Upper bound for a saved col/row, so a crafted value can't be huge. */
export const MAX_CELL_INDEX = 999;
/** Upper bound for the number of saved icons. */
export const MAX_SAVED_ICONS = 200;

const SAFE_ID = /^[A-Za-z0-9_-]{1,100}$/;

/** Columns and rows that fit a viewport (at least one of each). */
export function gridForViewport(width, height) {
  const usableWidth = width - GRID_MARGIN * 2;
  const usableHeight = height - TASKBAR_HEIGHT - GRID_MARGIN * 2;
  return {
    cols: Math.max(1, Math.floor(usableWidth / CELL_SIZE)),
    rows: Math.max(1, Math.floor(usableHeight / CELL_SIZE)),
  };
}

/** Top-left pixel position of a cell. */
export function cellToPixels({ col, row }) {
  return {
    x: GRID_MARGIN + col * CELL_SIZE,
    y: GRID_MARGIN + row * CELL_SIZE,
  };
}

/**
 * The cell an icon whose top-left corner is at (x, y) snaps to, or null
 * when that is outside the grid (the drop is then cancelled).
 */
export function pixelsToCell(x, y, grid) {
  const col = Math.round((x - GRID_MARGIN) / CELL_SIZE);
  const row = Math.round((y - GRID_MARGIN) / CELL_SIZE);
  if (col < 0 || row < 0 || col >= grid.cols || row >= grid.rows) return null;
  return { col, row };
}

const isCellIndex = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_CELL_INDEX;

/**
 * Cleans a layout that came from storage or the network: drops unsafe ids,
 * non-integer or out-of-range cells, and every icon after the first in a
 * cell, so the result never has two icons in one place. Returns null if the
 * input isn't a plain object.
 */
export function sanitizeLayout(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const clean = {};
  const taken = new Set();
  for (const [id, cell] of Object.entries(raw).slice(0, MAX_SAVED_ICONS)) {
    if (!SAFE_ID.test(id) || id === '__proto__') continue;
    if (!cell || !isCellIndex(cell.col) || !isCellIndex(cell.row)) continue;
    const key = `${cell.col}:${cell.row}`;
    if (taken.has(key)) continue;
    taken.add(key);
    clean[id] = { col: cell.col, row: cell.row };
  }
  return clean;
}

/**
 * Free cells in reading order for a desktop: top to bottom, then the next
 * column to the right. Past the last column it keeps going, so there is
 * always a free cell even when the window is too small for every icon.
 */
function* cellsInOrder(grid) {
  for (let col = 0; ; col += 1) {
    for (let row = 0; row < grid.rows; row += 1) yield { col, row };
  }
}

function placeInOrder(ids, grid, taken = new Set(), into = {}) {
  const cells = cellsInOrder(grid);
  for (const id of ids) {
    let cell = cells.next().value;
    while (taken.has(`${cell.col}:${cell.row}`)) cell = cells.next().value;
    taken.add(`${cell.col}:${cell.row}`);
    into[id] = cell;
  }
  return into;
}

/**
 * The layout to show: every app in `appIds` gets exactly one cell, no two
 * share one. Saved cells that fit the grid are kept; new apps and icons
 * that no longer fit (window got smaller) take the first free cells.
 */
export function resolveLayout(saved, appIds, grid) {
  const clean = sanitizeLayout(saved) || {};
  const layout = {};
  const taken = new Set();
  const homeless = [];
  for (const id of appIds) {
    const cell = clean[id];
    if (cell && cell.col < grid.cols && cell.row < grid.rows) {
      layout[id] = cell;
      taken.add(`${cell.col}:${cell.row}`);
    } else {
      homeless.push(id);
    }
  }
  return placeInOrder(homeless, grid, taken, layout);
}

/**
 * Moves an icon to `target`. If another icon is there, the two swap, so a
 * cell never holds two icons.
 */
export function moveIcon(layout, id, target) {
  const from = layout[id];
  if (!from) return layout;
  if (from.col === target.col && from.row === target.row) return layout;
  const next = { ...layout, [id]: { col: target.col, row: target.row } };
  const occupant = Object.keys(layout).find(
    (other) =>
      other !== id &&
      layout[other].col === target.col &&
      layout[other].row === target.row,
  );
  if (occupant) next[occupant] = { ...from };
  return next;
}

/** Lays the apps out alphabetically by name, top to bottom. */
export function sortByName(apps, grid) {
  const ids = [...apps]
    .sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
    )
    .map((app) => app.id);
  return placeInOrder(ids, grid);
}

/**
 * Closes the gaps: keeps the current order (top to bottom, then left to
 * right) but packs the icons into the first cells.
 */
export function autoArrange(layout, grid) {
  const ids = Object.keys(layout).sort((a, b) => {
    const ca = layout[a];
    const cb = layout[b];
    return ca.col - cb.col || ca.row - cb.row;
  });
  return placeInOrder(ids, grid);
}

/** True when two layouts put every icon in the same cell. */
export function sameLayout(a, b) {
  const ka = Object.keys(a || {});
  const kb = Object.keys(b || {});
  if (ka.length !== kb.length) return false;
  return ka.every(
    (id) => b[id] && a[id].col === b[id].col && a[id].row === b[id].row,
  );
}

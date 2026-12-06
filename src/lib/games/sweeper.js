// src/lib/games/sweeper.js
//
// Asteroid Sweeper (#91): pure minefield logic, no rendering. Clear every
// safe sector without hitting an asteroid.

export const SWEEPER_ROWS = 9;
export const SWEEPER_COLS = 9;
export const SWEEPER_MINES = 10;

const neighboursOf = (row, col, rows, cols) => {
  const cells = [];
  for (let dr = -1; dr <= 1; dr += 1) {
    for (let dc = -1; dc <= 1; dc += 1) {
      if (dr === 0 && dc === 0) continue;
      const r = row + dr;
      const c = col + dc;
      if (r >= 0 && r < rows && c >= 0 && c < cols) cells.push([r, c]);
    }
  }
  return cells;
};

/**
 * Builds a board. The first revealed cell and its neighbours are guaranteed
 * mine-free, so a run never ends on the first click.
 * `random` returns floats in [0, 1).
 */
export function createSweeperGame({
  rows = SWEEPER_ROWS,
  cols = SWEEPER_COLS,
  mines = SWEEPER_MINES,
  random = Math.random,
} = {}) {
  return {
    rows,
    cols,
    mineCount: Math.min(mines, rows * cols - 9),
    random,
    grid: null, // built on first reveal
    revealed: Array.from({ length: rows }, () => Array(cols).fill(false)),
    flagged: Array.from({ length: rows }, () => Array(cols).fill(false)),
    status: 'ready', // ready | playing | won | lost
    detonated: null,
  };
}

const buildGrid = (game, safeRow, safeCol) => {
  const { rows, cols, mineCount, random } = game;
  const safe = new Set(
    [[safeRow, safeCol], ...neighboursOf(safeRow, safeCol, rows, cols)].map(
      ([r, c]) => r * cols + c,
    ),
  );
  const spots = [];
  for (let i = 0; i < rows * cols; i += 1) {
    if (!safe.has(i)) spots.push(i);
  }
  // Fisher-Yates on the candidate spots, take the first mineCount.
  for (let i = spots.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [spots[i], spots[j]] = [spots[j], spots[i]];
  }
  const mineSet = new Set(spots.slice(0, mineCount));
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const mine = mineSet.has(r * cols + c);
      return {
        mine,
        count: mine
          ? 0
          : neighboursOf(r, c, rows, cols).filter(([nr, nc]) =>
              mineSet.has(nr * cols + nc),
            ).length,
      };
    }),
  );
};

const cloneBoard = ({ revealed, flagged }) => ({
  revealed: revealed.map((row) => [...row]),
  flagged: flagged.map((row) => [...row]),
});

/** Reveals a cell, flooding through zero-count regions. */
export function revealCell(game, row, col) {
  if (game.status === 'won' || game.status === 'lost') return game;
  if (game.flagged[row][col] || game.revealed[row][col]) return game;

  const grid = game.grid || buildGrid(game, row, col);
  const { revealed, flagged } = cloneBoard(game);

  if (grid[row][col].mine) {
    // Reveal everything for the game-over board.
    for (let r = 0; r < game.rows; r += 1) {
      for (let c = 0; c < game.cols; c += 1) revealed[r][c] = true;
    }
    return {
      ...game,
      grid,
      revealed,
      flagged,
      status: 'lost',
      detonated: [row, col],
    };
  }

  const stack = [[row, col]];
  while (stack.length) {
    const [r, c] = stack.pop();
    if (revealed[r][c] || flagged[r][c]) continue;
    revealed[r][c] = true;
    if (grid[r][c].count === 0) {
      for (const next of neighboursOf(r, c, game.rows, game.cols)) {
        if (!revealed[next[0]][next[1]]) stack.push(next);
      }
    }
  }

  const total = game.rows * game.cols - game.mineCount;
  const opened = revealed.flat().filter(Boolean).length;
  const status = opened === total ? 'won' : 'playing';
  return { ...game, grid, revealed, flagged, status };
}

/** Toggles a flag on a hidden cell. */
export function toggleFlag(game, row, col) {
  if (game.status === 'won' || game.status === 'lost') return game;
  if (game.revealed[row][col]) return game;
  const { flagged } = cloneBoard(game);
  flagged[row][col] = !flagged[row][col];
  return { ...game, flagged, status: game.grid ? game.status : 'ready' };
}

/** Flags placed, for the remaining-asteroids counter. */
export function flagCount(game) {
  return game.flagged.flat().filter(Boolean).length;
}

/**
 * Chord move: revealing an already-open number whose flag count matches
 * opens every hidden, unflagged neighbour.
 */
export function chordCell(game, row, col) {
  if (!game.grid || !game.revealed[row][col]) return game;
  const neighbours = neighboursOf(row, col, game.rows, game.cols);
  const flags = neighbours.filter(([r, c]) => game.flagged[r][c]).length;
  if (flags !== game.grid[row][col].count) return game;
  return neighbours.reduce(
    (next, [r, c]) =>
      next.status === 'lost' || game.flagged[r][c]
        ? next
        : revealCell(next, r, c),
    game,
  );
}

// Asteroid Sweeper logic (#91): first-click safety, flood reveal, flags,
// chord moves, win and loss. Pure logic, no DOM.
import {
  chordCell,
  createSweeperGame,
  flagCount,
  revealCell,
  toggleFlag,
} from '@/lib/games/sweeper';

const firstRandom = () => 0;

const minePositions = (game) => {
  const mines = [];
  game.grid.forEach((row, r) =>
    row.forEach((cell, c) => {
      if (cell.mine) mines.push([r, c]);
    }),
  );
  return mines;
};

describe('first reveal', () => {
  it('builds the grid on first click with the clicked area mine-free', () => {
    let game = createSweeperGame({ random: firstRandom });
    expect(game.grid).toBeNull();
    game = revealCell(game, 4, 4);
    expect(game.grid).not.toBeNull();
    expect(minePositions(game)).toHaveLength(game.mineCount);
    // The clicked cell and all its neighbours are safe.
    for (let r = 3; r <= 5; r += 1) {
      for (let c = 3; c <= 5; c += 1) {
        expect(game.grid[r][c].mine).toBe(false);
      }
    }
    expect(game.status).toBe('playing');
  });

  it('floods through zero-count regions', () => {
    const game = revealCell(createSweeperGame({ random: firstRandom }), 4, 4);
    const opened = game.revealed.flat().filter(Boolean).length;
    expect(opened).toBeGreaterThan(1);
  });
});

describe('flags', () => {
  it('toggles flags on hidden cells only', () => {
    let game = createSweeperGame({ random: firstRandom });
    game = toggleFlag(game, 0, 0);
    expect(game.flagged[0][0]).toBe(true);
    expect(flagCount(game)).toBe(1);
    game = toggleFlag(game, 0, 0);
    expect(game.flagged[0][0]).toBe(false);

    game = revealCell(game, 4, 4);
    if (game.revealed[4][4]) {
      const flagged = toggleFlag(game, 4, 4);
      expect(flagged.flagged[4][4]).toBe(false);
    }
  });

  it('a flagged cell cannot be revealed', () => {
    let game = createSweeperGame({ random: firstRandom });
    game = toggleFlag(game, 0, 0);
    const next = revealCell(game, 0, 0);
    expect(next.revealed[0][0]).toBe(false);
  });
});

describe('win and loss', () => {
  it('loses on a mine and reveals the board', () => {
    let game = revealCell(createSweeperGame({ random: firstRandom }), 4, 4);
    const [r, c] = minePositions(game)[0];
    game = revealCell(game, r, c);
    expect(game.status).toBe('lost');
    expect(game.detonated).toEqual([r, c]);
    expect(game.revealed.flat().every(Boolean)).toBe(true);
  });

  it('wins when every safe cell is open', () => {
    let game = revealCell(createSweeperGame({ random: firstRandom }), 4, 4);
    // Reveal every non-mine cell directly.
    game.grid.forEach((row, r) =>
      row.forEach((cell, c) => {
        if (!cell.mine && game.status !== 'won') {
          game = revealCell(game, r, c);
        }
      }),
    );
    expect(game.status).toBe('won');
  });

  it('ignores input after the run ends', () => {
    let game = revealCell(createSweeperGame({ random: firstRandom }), 4, 4);
    const [r, c] = minePositions(game)[0];
    game = revealCell(game, r, c);
    expect(revealCell(game, 0, 0)).toBe(game);
    expect(toggleFlag(game, 0, 0)).toBe(game);
  });
});

describe('chord', () => {
  // A hand-built 3x3 sector: mine in the corner, the centre open showing 1.
  const synthetic = () => ({
    rows: 3,
    cols: 3,
    mineCount: 1,
    random: firstRandom,
    grid: [
      [
        { mine: true, count: 0 },
        { mine: false, count: 1 },
        { mine: false, count: 0 },
      ],
      [
        { mine: false, count: 1 },
        { mine: false, count: 1 },
        { mine: false, count: 0 },
      ],
      [
        { mine: false, count: 0 },
        { mine: false, count: 0 },
        { mine: false, count: 0 },
      ],
    ],
    revealed: [
      [false, false, false],
      [false, true, false],
      [false, false, false],
    ],
    flagged: [
      [false, false, false],
      [false, false, false],
      [false, false, false],
    ],
    status: 'playing',
    detonated: null,
  });

  it('opens every hidden neighbour when flags match the number', () => {
    let game = synthetic();
    game = toggleFlag(game, 0, 0); // flag the mine
    game = chordCell(game, 1, 1);
    // All 8 safe cells are now open, which wins the sector.
    expect(game.revealed.flat().filter(Boolean)).toHaveLength(8);
    expect(game.status).toBe('won');
  });

  it('does nothing when the flag count does not match', () => {
    const game = synthetic();
    expect(chordCell(game, 1, 1)).toBe(game);
  });

  it('does nothing on a hidden cell', () => {
    const game = synthetic();
    expect(chordCell(game, 0, 1)).toBe(game);
  });
});

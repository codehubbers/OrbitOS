// Orbit Snake logic (#91): movement, growth, wall/self collision, input
// buffering and the speed curve. Pure logic, no canvas.
import {
  createSnakeGame,
  placeStar,
  queueDirection,
  SNAKE_MIN_TICK_MS,
  SNAKE_TICK_MS,
  stepSnake,
  tickForScore,
} from '@/lib/games/snake';

// Deterministic "random": always picks the first free cell.
const firstFree = () => 0;

const headAt = (game, x, y) => {
  expect(game.snake[0]).toEqual({ x, y });
};

describe('createSnakeGame', () => {
  it('starts centred, moving right, with a star on a free cell', () => {
    const game = createSnakeGame({ gridSize: 20, random: firstFree });
    expect(game.snake).toHaveLength(3);
    expect(game.direction).toBe('right');
    expect(game.score).toBe(0);
    expect(game.over).toBe(false);
    expect(game.star).toBeTruthy();
    expect(
      game.snake.some((c) => c.x === game.star.x && c.y === game.star.y),
    ).toBe(false);
  });
});

describe('stepSnake', () => {
  it('moves the head one cell and keeps length without food', () => {
    let game = createSnakeGame({ gridSize: 20, random: firstFree });
    const [hx, hy] = [game.snake[0].x, game.snake[0].y];
    game = stepSnake(game, firstFree);
    headAt(game, hx + 1, hy);
    expect(game.snake).toHaveLength(3);
  });

  it('grows and scores when eating the star', () => {
    let game = createSnakeGame({ gridSize: 20, random: firstFree });
    const [hx, hy] = [game.snake[0].x, game.snake[0].y];
    game = { ...game, star: { x: hx + 1, y: hy } };
    game = stepSnake(game, firstFree);
    expect(game.score).toBe(1);
    expect(game.snake).toHaveLength(4);
    expect(game.star).not.toEqual({ x: hx + 1, y: hy });
  });

  it('ends the run on wall contact', () => {
    let game = createSnakeGame({ gridSize: 20, random: firstFree });
    game = { ...game, snake: [{ x: 19, y: 10 }], direction: 'right' };
    game = stepSnake(game, firstFree);
    expect(game.over).toBe(true);
  });

  it('ends the run on self contact, but allows chasing the tail', () => {
    // A 4-long loop where the head turns into the second segment.
    const snake = [
      { x: 5, y: 5 },
      { x: 5, y: 6 },
      { x: 6, y: 6 },
      { x: 6, y: 5 },
    ];
    let game = {
      ...createSnakeGame({ gridSize: 20, random: firstFree }),
      snake,
      direction: 'down',
      star: { x: 0, y: 0 },
    };
    game = stepSnake(game, firstFree);
    expect(game.over).toBe(true);

    // Same shape but moving into the cell the tail just left is fine.
    game = {
      ...createSnakeGame({ gridSize: 20, random: firstFree }),
      snake,
      direction: 'right',
      star: { x: 0, y: 0 },
    };
    game = stepSnake(game, firstFree);
    expect(game.over).toBe(false);
    headAt(game, 6, 5);
  });

  it('is a no-op once the run is over', () => {
    const game = { ...createSnakeGame({ random: firstFree }), over: true };
    expect(stepSnake(game, firstFree)).toBe(game);
  });
});

describe('queueDirection', () => {
  it('ignores 180° turns and duplicates', () => {
    let game = createSnakeGame({ random: firstFree });
    game = queueDirection(game, 'left'); // opposite of 'right'
    expect(game.queue).toEqual([]);
    game = queueDirection(game, 'up');
    game = queueDirection(game, 'up');
    expect(game.queue).toEqual(['up']);
  });

  it('buffers two quick turns within one tick', () => {
    let game = createSnakeGame({ random: firstFree });
    game = queueDirection(game, 'up');
    game = queueDirection(game, 'left'); // legal relative to 'up'
    expect(game.queue).toEqual(['up', 'left']);
    game = stepSnake(game, firstFree);
    expect(game.direction).toBe('up');
    expect(game.queue).toEqual(['left']);
  });

  it('rejects unknown directions', () => {
    const game = createSnakeGame({ random: firstFree });
    expect(queueDirection(game, 'northeast')).toBe(game);
  });
});

describe('placeStar', () => {
  it('returns null when the board is full', () => {
    const full = [];
    for (let y = 0; y < 4; y += 1)
      for (let x = 0; x < 4; x += 1) full.push({ x, y });
    expect(placeStar(full, 4, firstFree)).toBeNull();
  });
});

describe('tickForScore', () => {
  it('speeds up with score but never below the floor', () => {
    expect(tickForScore(0)).toBe(SNAKE_TICK_MS);
    expect(tickForScore(5)).toBeLessThan(SNAKE_TICK_MS);
    expect(tickForScore(1000)).toBe(SNAKE_MIN_TICK_MS);
  });
});

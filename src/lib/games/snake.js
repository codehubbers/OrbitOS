// src/lib/games/snake.js
//
// Orbit Snake (#91): pure grid logic, no rendering. The snake is a comet
// collecting stars; the board is a torus-free box, walls end the run.

export const SNAKE_GRID = 20;
export const SNAKE_TICK_MS = 120;
// Speeds up a touch with every star, down to this floor.
export const SNAKE_MIN_TICK_MS = 60;
export const SNAKE_TICK_STEP_MS = 2;

const DIRECTIONS = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

export const KEY_DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  w: 'up',
  s: 'down',
  a: 'left',
  d: 'right',
  W: 'up',
  S: 'down',
  A: 'left',
  D: 'right',
};

const isOpposite = (a, b) =>
  DIRECTIONS[a].x + DIRECTIONS[b].x === 0 &&
  DIRECTIONS[a].y + DIRECTIONS[b].y === 0;

const sameCell = (a, b) => a.x === b.x && a.y === b.y;

/** Places a star on a free cell. `random` returns floats in [0, 1). */
export function placeStar(snake, gridSize = SNAKE_GRID, random = Math.random) {
  const free = [];
  for (let y = 0; y < gridSize; y += 1) {
    for (let x = 0; x < gridSize; x += 1) {
      if (!snake.some((cell) => cell.x === x && cell.y === y)) {
        free.push({ x, y });
      }
    }
  }
  if (free.length === 0) return null;
  return free[Math.floor(random() * free.length)];
}

export function createSnakeGame({
  gridSize = SNAKE_GRID,
  random = Math.random,
} = {}) {
  const centre = Math.floor(gridSize / 2);
  const snake = [
    { x: centre, y: centre },
    { x: centre - 1, y: centre },
    { x: centre - 2, y: centre },
  ];
  return {
    gridSize,
    snake,
    direction: 'right',
    // Buffered turns, so two quick keys inside one tick both apply.
    queue: [],
    star: placeStar(snake, gridSize, random),
    score: 0,
    over: false,
  };
}

/** Queues a direction change; illegal 180° turns are ignored. */
export function queueDirection(game, direction) {
  if (!DIRECTIONS[direction]) return game;
  // Cap the queue so mashing keys cannot pile up delayed turns.
  if (game.queue.length >= 3) return game;
  const last = game.queue.length
    ? game.queue[game.queue.length - 1]
    : game.direction;
  if (direction === last || isOpposite(direction, last)) return game;
  return { ...game, queue: [...game.queue, direction] };
}

/** Advances one tick. Returns a new game object. */
export function stepSnake(game, random = Math.random) {
  if (game.over) return game;

  const queue = [...game.queue];
  const direction = queue.shift() || game.direction;
  const head = game.snake[0];
  const next = {
    x: head.x + DIRECTIONS[direction].x,
    y: head.y + DIRECTIONS[direction].y,
  };

  const hitsWall =
    next.x < 0 ||
    next.y < 0 ||
    next.x >= game.gridSize ||
    next.y >= game.gridSize;

  const eating = game.star && sameCell(next, game.star);
  // The tail cell frees up this tick unless we grow, so moving into it is safe.
  const body = eating ? game.snake : game.snake.slice(0, -1);
  const hitsSelf = body.some((cell) => sameCell(cell, next));

  if (hitsWall || hitsSelf) {
    return { ...game, direction, queue, over: true };
  }

  const snake = [next, ...body];
  return {
    ...game,
    snake,
    direction,
    queue,
    star: eating ? placeStar(snake, game.gridSize, random) : game.star,
    score: eating ? game.score + 1 : game.score,
  };
}

/** Tick interval for a score: the comet accelerates as it feeds. */
export function tickForScore(score) {
  return Math.max(
    SNAKE_MIN_TICK_MS,
    SNAKE_TICK_MS - score * SNAKE_TICK_STEP_MS,
  );
}

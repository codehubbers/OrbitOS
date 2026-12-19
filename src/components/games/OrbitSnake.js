// src/components/games/OrbitSnake.js
//
// Orbit Snake (#91): pilot a comet, collect stars, don't hit the void edge
// or your own tail. Canvas rendering; all rules live in lib/games/snake.js.

import { useCallback, useEffect, useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import useGameLoop from '@/hooks/useGameLoop';
import useKeyboard from '@/hooks/useKeyboard';
import {
  createSnakeGame,
  KEY_DIRECTIONS,
  queueDirection,
  stepSnake,
  tickForScore,
} from '@/lib/games/snake';

const CELL = 18;
const HUD = 34;

const PALETTE = {
  space: '#070b1a',
  grid: 'rgba(90, 120, 255, 0.10)',
  edge: 'rgba(139, 156, 255, 0.5)',
  cometHead: '#ffe9a8',
  cometTail: '#ff9d5c',
  cometGlow: 'rgba(255, 170, 90, 0.25)',
  star: '#9fd8ff',
  starCore: '#ffffff',
};

function draw(ctx, game, pulse, labels) {
  const size = game.gridSize * CELL;
  // The canvas backing store is scaled by devicePixelRatio; map drawing
  // coordinates back to CSS pixels so the board stays sharp on HiDPI.
  const dpr = ctx.canvas.width / size || 1;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = PALETTE.space;
  ctx.fillRect(0, 0, size, size + HUD);

  ctx.strokeStyle = PALETTE.grid;
  for (let i = 1; i < game.gridSize; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * CELL, 0);
    ctx.lineTo(i * CELL, size);
    ctx.moveTo(0, i * CELL);
    ctx.lineTo(size, i * CELL);
    ctx.stroke();
  }

  // A visible frame: the board edge must read clearly against the backdrop,
  // otherwise it is impossible to tell where the void starts.
  ctx.strokeStyle = PALETTE.edge;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, size - 2, size - 2);

  if (game.star) {
    const cx = game.star.x * CELL + CELL / 2;
    const cy = game.star.y * CELL + CELL / 2;
    const r = CELL * (0.28 + 0.08 * Math.sin(pulse / 200));
    ctx.fillStyle = PALETTE.star;
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = (i * Math.PI) / 5 - Math.PI / 2;
      const radius = i % 2 === 0 ? r : r * 0.45;
      const x = cx + radius * Math.cos(angle);
      const y = cy + radius * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.starCore;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  game.snake.forEach((cell, index) => {
    const t = index / Math.max(1, game.snake.length - 1);
    const cx = cell.x * CELL + CELL / 2;
    const cy = cell.y * CELL + CELL / 2;
    const radius = CELL * (0.46 - 0.22 * t);
    if (index === 0) {
      ctx.fillStyle = PALETTE.cometGlow;
      ctx.beginPath();
      ctx.arc(cx, cy, CELL * 0.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.cometHead;
    } else {
      ctx.fillStyle = PALETTE.cometTail;
      ctx.globalAlpha = 1 - 0.55 * t;
    }
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  });

  ctx.fillStyle = '#c7d2ff';
  ctx.font = '13px system-ui, sans-serif';
  ctx.fillText(labels.score(game.score), 10, size + 22);
  if (game.over) {
    ctx.fillStyle = 'rgba(7, 11, 26, 0.75)';
    ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#ffe9a8';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(labels.gameOver, size / 2, size / 2 - 8);
    ctx.font = '14px system-ui, sans-serif';
    ctx.fillText(labels.restartHint, size / 2, size / 2 + 18);
    ctx.textAlign = 'left';
  }
}

const SNAKE_KEYS = [
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'w',
  'a',
  's',
  'd',
  ' ',
];

export default function OrbitSnake({ running, onScore, best }) {
  const { t } = useI18n();
  const canvasRef = useRef(null);
  const rootRef = useRef(null);
  const [game, setGame] = useState(() => createSnakeGame());
  const gameRef = useRef(game);
  gameRef.current = game;
  const accRef = useRef(0);
  const pulseRef = useRef(0);
  const reportedRef = useRef(false);
  const labelsRef = useRef(null);
  labelsRef.current = {
    score: (score) => t('games.snake.canvasScore', { score }),
    gameOver: t('games.snake.gameOver'),
    restartHint: t('games.snake.restartHint'),
  };

  const restart = useCallback(() => {
    reportedRef.current = false;
    accRef.current = 0;
    setGame(createSnakeGame());
  }, []);

  useGameLoop(
    (delta) => {
      pulseRef.current += delta;
      if (!gameRef.current.over) {
        accRef.current += delta;
        const tick = tickForScore(gameRef.current.score);
        if (accRef.current >= tick) {
          accRef.current %= tick;
          setGame((current) => stepSnake(current));
        }
      }
      const ctx = canvasRef.current?.getContext('2d');
      if (ctx) draw(ctx, gameRef.current, pulseRef.current, labelsRef.current);
    },
    { running },
  );

  // Save the score in the same commit that ends the game; waiting for the
  // next animation frame loses it if the window closes in between.
  useEffect(() => {
    if (game.over && !reportedRef.current) {
      reportedRef.current = true;
      onScore(game.score);
    }
  }, [game, onScore]);

  // Always draw the first frame, and re-render canvas text when language changes.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) draw(ctx, gameRef.current, pulseRef.current, labelsRef.current);
  }, [t]);

  const { onKeyDown } = useKeyboard(
    (key) => {
      if (key === ' ' || key === 'Spacebar') {
        if (gameRef.current.over) restart();
        return;
      }
      const direction = KEY_DIRECTIONS[key];
      if (direction) setGame((current) => queueDirection(current, direction));
    },
    { keys: SNAKE_KEYS },
  );

  // Grab focus on mount and whenever the window becomes active again, so
  // arrow keys never go nowhere while the comet is moving.
  useEffect(() => {
    if (running) rootRef.current?.focus();
  }, [running]);

  const size = game.gridSize * CELL;
  const dpr = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1;
  // Show the best live: once the run passes the old record the line climbs
  // with it instead of waiting for the game-over save.
  const shownBest = Math.max(typeof best === 'number' ? best : 0, game.score);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="application"
      aria-label={t('games.snake.ariaLabel')}
      onKeyDown={onKeyDown}
      className="flex flex-col items-center gap-1 p-2 focus:outline-none"
    >
      <canvas
        ref={canvasRef}
        width={size * dpr}
        height={(size + HUD) * dpr}
        style={{ width: size, height: size + HUD }}
        className="rounded-lg"
        data-testid="snake-canvas"
      />
      <p className="text-xs text-indigo-200">
        {t('games.snake.controlsHint')}
        {shownBest > 0
          ? ` · ${t('games.snake.bestScore', { score: shownBest })}`
          : ''}
      </p>
    </div>
  );
}

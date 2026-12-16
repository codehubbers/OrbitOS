// src/components/games/AsteroidSweeper.js
//
// Asteroid Sweeper (#91): chart the sector without detonating an asteroid.
// Left-click reveals, right-click plants a beacon, clicking an open number
// chords. Keyboard: Enter/Space reveals the focused cell, F flags it.
// All rules live in lib/games/sweeper.js.

import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import useKeyboard from '@/hooks/useKeyboard';
import {
  chordCell,
  createSweeperGame,
  flagCount,
  revealCell,
  toggleFlag,
} from '@/lib/games/sweeper';

const COUNT_COLORS = [
  '',
  'text-sky-300',
  'text-emerald-300',
  'text-rose-300',
  'text-violet-300',
  'text-amber-300',
  'text-cyan-300',
  'text-pink-300',
  'text-slate-300',
];

function Cell({ game, row, col, onReveal, onFlag, onChord, t }) {
  const revealed = game.revealed[row][col];
  const flagged = game.flagged[row][col];
  const cell = game.grid?.[row]?.[col];
  const detonated =
    game.detonated && game.detonated[0] === row && game.detonated[1] === col;

  let content = '';
  if (revealed && cell?.mine) content = '☄️';
  else if (revealed && cell?.count > 0) content = cell.count;
  else if (flagged) content = '🚩';

  return (
    <button
      type="button"
      aria-label={
        revealed
          ? cell?.mine
            ? t('games.sweeper.cellAsteroid')
            : cell?.count
              ? t('games.sweeper.cellNearby', { count: cell.count })
              : t('games.sweeper.cellEmpty')
          : flagged
            ? t('games.sweeper.cellFlagged')
            : t('games.sweeper.cellHidden')
      }
      disabled={game.status === 'won' || game.status === 'lost'}
      data-row={row}
      data-col={col}
      onClick={() => (revealed ? onChord(row, col) : onReveal(row, col))}
      onContextMenu={(e) => {
        e.preventDefault();
        onFlag(row, col);
      }}
      className={`w-8 h-8 flex items-center justify-center text-sm font-bold rounded-[4px] select-none
        ${
          revealed
            ? detonated
              ? 'bg-red-600'
              : 'bg-indigo-950'
            : 'bg-indigo-800 hover:bg-indigo-700 active:bg-indigo-600'
        }
        ${revealed && cell && !cell.mine ? COUNT_COLORS[cell.count] : ''}
        disabled:cursor-default focus:outline-none focus-visible:ring-1 focus-visible:ring-sky-300`}
    >
      {content}
    </button>
  );
}

export default function AsteroidSweeper({ running, onWin, best }) {
  const { t } = useI18n();
  const rootRef = useRef(null);
  const [game, setGame] = useState(() => createSweeperGame());
  const [seconds, setSeconds] = useState(0);
  const reportedRef = useRef(false);

  const playing = game.status === 'playing';
  const over = game.status === 'won' || game.status === 'lost';

  // The clock only ticks while the window is focused and the run is live.
  useEffect(() => {
    if (!running || !playing) return undefined;
    const timer = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [running, playing]);

  useEffect(() => {
    if (game.status === 'won' && !reportedRef.current) {
      reportedRef.current = true;
      onWin(seconds);
    }
  }, [game.status, seconds, onWin]);

  const restart = () => {
    reportedRef.current = false;
    setSeconds(0);
    setGame(createSweeperGame());
  };

  const { onKeyDown } = useKeyboard(
    (key, event) => {
      if (key === ' ' || key === 'Spacebar') {
        restart();
        return;
      }
      if (key.toLowerCase() === 'f') {
        // F flags the focused cell, the keyboard equivalent of right-click.
        const cell = event.target?.closest?.('button[data-row]');
        if (cell) {
          setGame((current) =>
            toggleFlag(
              current,
              Number(cell.dataset.row),
              Number(cell.dataset.col),
            ),
          );
        }
      }
    },
    { keys: [' ', 'f'] },
  );

  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  const remaining = game.mineCount - flagCount(game);

  return (
    <div
      ref={rootRef}
      tabIndex={0}
      role="application"
      aria-label={t('games.sweeper.ariaLabel')}
      onKeyDown={onKeyDown}
      className="flex flex-col items-center gap-2 p-3 focus:outline-none"
    >
      <div className="flex items-center gap-4 text-sm text-indigo-100">
        <span aria-label={t('games.sweeper.asteroidsRemaining')}>
          ☄️ {remaining}
        </span>
        <button
          type="button"
          onClick={restart}
          aria-label={t('games.sweeper.newSector')}
          className="px-2 py-0.5 rounded bg-indigo-700 hover:bg-indigo-600"
        >
          {game.status === 'won' ? '😎' : game.status === 'lost' ? '💥' : '🙂'}
        </button>
        <span aria-label={t('games.sweeper.elapsedSeconds')}>
          ⏱ {t('games.sweeper.secondsValue', { seconds })}
        </span>
      </div>

      <div
        className="grid gap-[3px] p-2 rounded-lg bg-indigo-950/60"
        style={{ gridTemplateColumns: `repeat(${game.cols}, minmax(0, 1fr))` }}
        data-testid="sweeper-grid"
      >
        {Array.from({ length: game.rows }, (_, r) =>
          Array.from({ length: game.cols }, (_, c) => (
            <Cell
              key={`${r}-${c}`}
              game={game}
              row={r}
              col={c}
              t={t}
              onReveal={(row, col) =>
                setGame((current) => revealCell(current, row, col))
              }
              onFlag={(row, col) =>
                setGame((current) => toggleFlag(current, row, col))
              }
              onChord={(row, col) =>
                setGame((current) => chordCell(current, row, col))
              }
            />
          )),
        )}
      </div>

      <p className="text-xs text-indigo-200 h-4" role="status">
        {game.status === 'won' &&
          (typeof best === 'number'
            ? `${t('games.sweeper.won', { seconds })} · ${t('games.sweeper.best', { seconds: best })}`
            : t('games.sweeper.won', { seconds }))}
        {game.status === 'lost' && t('games.sweeper.lost')}
        {!over &&
          typeof best === 'number' &&
          t('games.sweeper.best', { seconds: best })}
      </p>
    </div>
  );
}

// src/pages/apps/games.js
//
// Games (#91): the OrbitOS mini games pack. A launcher with per-user high
// scores, Orbit Snake and Asteroid Sweeper. Games only run while this window
// is active and not minimised, and keyboard input is scoped to the focused
// game view (see hooks/useGameLoop.js and hooks/useKeyboard.js).

import { useCallback, useEffect, useState } from 'react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import OrbitSnake from '@/components/games/OrbitSnake';
import AsteroidSweeper from '@/components/games/AsteroidSweeper';
import { loadScores, recordScore } from '@/lib/games/highScores';

export const GAMES_APP_ID = 'games';

const GAME_LIST = [
  {
    id: 'snake',
    title: 'Orbit Snake',
    blurb: 'Pilot the comet. Eat stars, dodge the void.',
    art: '🛰️',
    scoreLabel: (v) => `${v} stars`,
  },
  {
    id: 'sweeper',
    title: 'Asteroid Sweeper',
    blurb: 'Chart the sector without detonating an asteroid.',
    art: '☄️',
    scoreLabel: (v) => `${v}s best`,
  },
];

/** True while this window is the active one and not minimised. */
export function useWindowRunning(appId = GAMES_APP_ID) {
  const { state } = useApp();
  const self = state.openApps.find((app) => app.id === appId);
  return state.activeApp === appId && Boolean(self) && !self.isMinimized;
}

export default function GamesApp() {
  const { user } = useAuth();
  const userKey = user?.id || user?._id || 'anon';
  const [view, setView] = useState('launcher');
  const [scores, setScores] = useState(() => loadScores(userKey));

  useEffect(() => {
    setScores(loadScores(userKey));
  }, [userKey]);

  // The launcher is always "running"; games pause on minimise/blur.
  const running = useWindowRunning();

  const saveSnake = useCallback(
    (score) => {
      if (score > 0) setScores(recordScore(userKey, 'snake', score, 'high'));
    },
    [userKey],
  );
  const saveSweeper = useCallback(
    (seconds) => {
      setScores(recordScore(userKey, 'sweeper', seconds, 'low'));
    },
    [userKey],
  );

  const back = (
    <button
      type="button"
      onClick={() => setView('launcher')}
      className="self-start px-2 py-1 text-sm rounded bg-indigo-800 hover:bg-indigo-700 text-indigo-100"
    >
      ← Arcade
    </button>
  );

  return (
    <div className="flex flex-col h-full overflow-y-auto bg-gradient-to-b from-[#070b1a] to-[#101736] text-indigo-100">
      {view === 'launcher' && (
        <div className="flex flex-col items-center gap-4 p-6">
          <h2 className="text-xl font-bold tracking-wide">🕹️ Orbit Arcade</h2>
          <div className="grid gap-3 w-full max-w-md">
            {GAME_LIST.map((game) => (
              <button
                key={game.id}
                type="button"
                onClick={() => setView(game.id)}
                className="flex items-center gap-4 p-4 rounded-xl bg-indigo-900/50 hover:bg-indigo-800/60 border border-indigo-700/50 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-300"
              >
                <span className="text-3xl" aria-hidden>
                  {game.art}
                </span>
                <span className="flex-1">
                  <span className="block font-semibold">{game.title}</span>
                  <span className="block text-xs text-indigo-300">
                    {game.blurb}
                  </span>
                </span>
                {typeof scores[game.id] === 'number' && (
                  <span className="text-xs text-amber-300 whitespace-nowrap">
                    {game.scoreLabel(scores[game.id])}
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="text-xs text-indigo-400">
            High scores are saved on this device for your account.
          </p>
        </div>
      )}

      {view === 'snake' && (
        <div className="flex flex-col items-center gap-1 p-2">
          {back}
          <OrbitSnake
            running={running}
            onScore={saveSnake}
            best={scores.snake}
          />
        </div>
      )}

      {view === 'sweeper' && (
        <div className="flex flex-col items-center gap-1 p-2">
          {back}
          <AsteroidSweeper
            running={running}
            onWin={saveSweeper}
            best={scores.sweeper}
          />
        </div>
      )}
    </div>
  );
}

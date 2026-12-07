// src/lib/games/highScores.js
//
// Per-user high scores for the Games app (#91), localStorage first; a server
// route can replace this later without touching the games.

const PREFIX = 'orbitos-games:scores:';

const storageAvailable = () =>
  typeof window !== 'undefined' && Boolean(window.localStorage);

/** Loads the score table for a user (`anon` when signed out). */
export function loadScores(userKey = 'anon') {
  if (!storageAvailable()) return {};
  try {
    const raw = window.localStorage.getItem(`${PREFIX}${userKey}`);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Persists the whole table; returns it for convenience. */
export function saveScores(userKey, scores) {
  if (!storageAvailable()) return scores;
  try {
    window.localStorage.setItem(`${PREFIX}${userKey}`, JSON.stringify(scores));
  } catch {
    // Storage full or blocked: scores simply stay session-local.
  }
  return scores;
}

/**
 * Records a result. `better: 'high'` keeps the biggest number (Snake),
 * `'low'` keeps the smallest (Sweeper seconds). Returns the new table.
 */
export function recordScore(userKey, gameId, value, better = 'high') {
  const scores = loadScores(userKey);
  const current = scores[gameId];
  const wins =
    typeof current !== 'number' ||
    (better === 'high' ? value > current : value < current);
  if (!wins) return scores;
  return saveScores(userKey, { ...scores, [gameId]: value });
}

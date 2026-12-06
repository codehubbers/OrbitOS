// Desktop icon positions (#93): where each icon sits, kept per user.
//
// Signed in, the layout is saved to user preferences (`desktopIcons`) with
// a debounce so dragging doesn't spam the API. A copy also goes to
// localStorage, per user, which covers guests, the local admin and the
// moment before a save reaches the server.
//
// Positions only exist on the client: until the hook has measured the
// window, `layout` is null and the desktop renders no icons, so the server
// HTML and the first client render match (no hydration mismatch, #4).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import {
  autoArrange as packLayout,
  gridForViewport,
  moveIcon,
  resolveLayout,
  sameLayout,
  sanitizeLayout,
  sortByName as sortLayoutByName,
} from '@/lib/desktopLayout';

export const LAYOUT_STORAGE_PREFIX = 'orbitos-desktop-icons:';
export const LAYOUT_SAVE_DEBOUNCE_MS = 1000;

const storageKey = (userId) => `${LAYOUT_STORAGE_PREFIX}${userId || 'guest'}`;

function readLocal(userId) {
  try {
    return sanitizeLayout(JSON.parse(localStorage.getItem(storageKey(userId))));
  } catch {
    return null;
  }
}

function writeLocal(userId, layout) {
  try {
    localStorage.setItem(storageKey(userId), JSON.stringify(layout));
  } catch {
    // Storage full or blocked: the server copy (if any) still has it.
  }
}

export default function useDesktopLayout(apps) {
  const { user, isLoading: authLoading } = useAuth() || {};
  const userId = user?._id || user?.id || null;
  const appIds = useMemo(() => apps.map((app) => app.id), [apps]);
  const appIdsKey = appIds.join('|');

  const [grid, setGrid] = useState(null);
  // What the user arranged, possibly with cells the window is too small
  // for right now. `layout` below is what fits the current grid.
  const [saved, setSaved] = useState(null);
  const saveTimer = useRef(null);

  // Measure the window, and re-measure on resize so icons re-flow.
  useEffect(() => {
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        setGrid((prev) => {
          const next = gridForViewport(window.innerWidth, window.innerHeight);
          return prev && prev.cols === next.cols && prev.rows === next.rows
            ? prev
            : next;
        }),
      );
    };
    measure();
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', measure);
    };
  }, []);

  // Load the layout whenever the account changes. Server preferences win;
  // the local copy is the fallback.
  const serverLayout = user?.preferences?.desktopIcons;
  useEffect(() => {
    if (authLoading) return;
    clearTimeout(saveTimer.current);
    setSaved(sanitizeLayout(serverLayout) || readLocal(userId) || {});
    // serverLayout is read once per account on purpose: our own saves
    // update it on the server, not in the auth user we were handed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, authLoading]);

  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const layout = useMemo(
    () => (grid && saved ? resolveLayout(saved, appIds, grid) : null),
    // appIdsKey stands in for appIds, which is a new array every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [grid, saved, appIdsKey],
  );

  const persist = useCallback(
    (next) => {
      writeLocal(userId, next);
      if (!userId) return;
      clearTimeout(saveTimer.current);
      saveTimer.current = setTimeout(() => {
        // Only the desktopIcons key: the API merges per top-level key, so
        // this can't overwrite other preferences (#127).
        fetch('/api/users/preferences', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ preferences: { desktopIcons: next } }),
        }).catch(() => {
          // Best effort: the local copy still has the layout.
        });
      }, LAYOUT_SAVE_DEBOUNCE_MS);
    },
    [userId],
  );

  // Stores a change on top of what is on screen, so icons that were only
  // auto-placed get pinned where they are instead of shuffling when another
  // icon moves. Saved cells the window is too small for are kept, so those
  // icons go back when the window grows. Entries for apps that no longer
  // exist are dropped, so a stale cell can't clash with a live icon later.
  const commit = useCallback(
    (changes, { replace = false } = {}) => {
      const base = { ...layout };
      for (const id of Object.keys(base)) {
        if (saved?.[id] && !sameLayout({ id: saved[id] }, { id: base[id] })) {
          base[id] = saved[id];
        }
      }
      const merged = replace ? changes : { ...base, ...changes };
      const next = {};
      for (const id of appIds) if (merged[id]) next[id] = merged[id];
      if (sameLayout(next, saved)) return;
      setSaved(next);
      persist(next);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, saved, appIdsKey, persist],
  );

  const move = useCallback(
    (id, target) => {
      if (!layout) return;
      const next = moveIcon(layout, id, target);
      const changes = {};
      for (const key of Object.keys(next)) {
        if (
          next[key].col !== layout[key].col ||
          next[key].row !== layout[key].row
        ) {
          changes[key] = next[key];
        }
      }
      if (Object.keys(changes).length) commit(changes);
    },
    [layout, commit],
  );

  const sortByName = useCallback(() => {
    if (grid) commit(sortLayoutByName(apps, grid), { replace: true });
  }, [apps, grid, commit]);

  const autoArrange = useCallback(() => {
    if (grid && layout) commit(packLayout(layout, grid), { replace: true });
  }, [grid, layout, commit]);

  return { layout, grid, move, sortByName, autoArrange };
}

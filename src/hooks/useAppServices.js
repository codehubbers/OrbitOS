import { useEffect, useRef } from 'react';

/**
 * Keeps one set of services per open app id (#203).
 *
 * Desktop used to build new services (top bar, menus, shortcuts, About)
 * on every render, so Notes received new service objects each time and
 * its effects that depend on them ran again. Services are created the
 * first time an app is rendered and reused until its window closes;
 * opening the app again starts with fresh ones.
 *
 * @param {{ id: string }[]} openApps - the apps with an open window.
 * @param {(app: object) => object|null} createServices - builds the
 *   services for an app, or null when it has none.
 * @returns {(app: object) => object|null} the services for an open app.
 */
export default function useAppServices(openApps, createServices) {
  const cacheRef = useRef(new Map());

  useEffect(() => {
    const open = new Set(openApps.map((app) => app.id));
    for (const id of cacheRef.current.keys()) {
      if (!open.has(id)) cacheRef.current.delete(id);
    }
  }, [openApps]);

  return (app) => {
    const cache = cacheRef.current;
    if (!cache.has(app.id)) cache.set(app.id, createServices(app));
    return cache.get(app.id);
  };
}

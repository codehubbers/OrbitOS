// src/lib/pwa.js
//
// Registers the service worker in public/sw.js (#112) and reports when a new
// version is ready, so the UI can ask before reloading.

export const SW_URL = '/sw.js';

/**
 * Whether this page should register the service worker. Development builds
 * skip it: a cached shell fights with hot reload.
 */
export function shouldRegister(
  env = process.env.NODE_ENV,
  nav = globalThis.navigator,
) {
  return env === 'production' && Boolean(nav && 'serviceWorker' in nav);
}

/**
 * Register the worker and call onUpdate(applyUpdate) once a new version has
 * installed while an older one still controls the page. applyUpdate() tells
 * the waiting worker to take over; every tab it already controlled then
 * reloads once, including the tabs where the user did not click.
 *
 * @param {Object} options
 * @param {string} options.buildId - changes on every deploy, so the browser
 *   sees a new script URL and installs the new worker
 * @param {(applyUpdate: () => void) => void} options.onUpdate
 * @param {ServiceWorkerContainer} [options.container]
 * @param {{ reload: () => void }} [options.location]
 * @returns {Promise<ServiceWorkerRegistration|null>}
 */
export async function registerServiceWorker({
  buildId,
  onUpdate,
  container = globalThis.navigator?.serviceWorker,
  location = globalThis.location,
}) {
  if (!container) return null;

  const url = `${SW_URL}?v=${encodeURIComponent(buildId || 'dev')}`;
  const registration = await container.register(url, { scope: '/' });

  // Reload once when a new worker replaces the one controlling this tab.
  //
  // A worker only replaces an active one after a user accepted the update,
  // in this tab or in any other: its activate step then deletes the old
  // build's caches and claims every open tab. So every tab that was already
  // controlled must reload, or it keeps running old code whose chunks are
  // gone. Reacting to controllerchange itself, rather than broadcasting the
  // acceptance to the other tabs, leaves no race between a message and the
  // takeover.
  //
  // The first worker also fires controllerchange (clients.claim()) in a tab
  // that had no controller; reloading then would reset the page the visitor
  // is using, so that change only marks the tab as controlled. The
  // reloading guard stops DevTools "update on reload" loops.
  let controlled = Boolean(container.controller);
  let reloading = false;
  container.addEventListener('controllerchange', () => {
    if (!controlled) {
      controlled = true;
      return;
    }
    if (reloading) return;
    reloading = true;
    location.reload();
  });

  const announce = (worker) => {
    // No controller means this is the first install, not an update.
    if (!worker || !container.controller) return;
    onUpdate(() => {
      worker.postMessage({ type: 'SKIP_WAITING' });
    });
  };

  if (registration.waiting) {
    announce(registration.waiting);
  }

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') announce(worker);
    });
  });

  return registration;
}

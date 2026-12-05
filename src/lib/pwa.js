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
 * the waiting worker to take over; the page reloads when it does.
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

  // Reload once, and only when the new worker has taken control after the
  // user accepted the update. The first worker also changes the controller
  // (clients.claim()), and reloading then would reset the page the visitor
  // is using. The reloading guard stops DevTools "update on reload" loops.
  let updateAccepted = false;
  let reloading = false;
  container.addEventListener('controllerchange', () => {
    if (!updateAccepted || reloading) return;
    reloading = true;
    location.reload();
  });

  const announce = (worker) => {
    // No controller means this is the first install, not an update.
    if (!worker || !container.controller) return;
    onUpdate(() => {
      updateAccepted = true;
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

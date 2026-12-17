/* OrbitOS service worker (#112).
 *
 * Hand-written instead of next-pwa/Workbox: the caching rules fit on one
 * screen, and next-pwa does not follow Next 15 releases closely.
 *
 * What it caches, and why it is safe for several accounts on one browser:
 *   - Pages (HTML) are the same for every user: OrbitOS renders them on the
 *     client and fetches account data from /api afterwards. Network first,
 *     the cached copy (or /offline) only when the network fails.
 *   - /_next/static files have a content hash in their name, so a cached
 *     copy is never stale: cache first.
 *   - Icons, wallpapers, sounds and the manifest: served from the cache,
 *     refreshed in the background.
 *   - /api/* and the socket are never touched: logged-in data always comes
 *     from the network, so one user can never see another user's response.
 *
 * Updates: the page registers /sw.js?v=<build id>. A new deploy changes the
 * URL, the browser installs the new worker and leaves it waiting; the page
 * shows "Update available" and posts SKIP_WAITING when the user accepts.
 */

const VERSION = new URL(self.location.href).searchParams.get('v') || 'dev';
const PREFIX = 'orbitos-';
const SHELL_CACHE = `${PREFIX}shell-${VERSION}`;
const STATIC_CACHE = `${PREFIX}static-${VERSION}`;
const ASSET_CACHE = `${PREFIX}assets`;

const OFFLINE_URL = '/offline';

// Small, user-independent files needed to start the app without a network.
// Wallpapers are left out on purpose (several MB each): the one in use is
// cached the first time the desktop shows it.
const PRECACHE_URLS = [
  '/',
  OFFLINE_URL,
  '/site.webmanifest',
  '/favicon.ico',
  '/apple-touch-icon.png',
  '/icons/favicon/icon-192.png',
  '/icons/favicon/icon-512.png',
  '/icons/favicon/icon-maskable-512.png',
  // Shown on the offline screen.
  '/icons/favicon/orbitos-logo.svg',
];

const ASSET_PREFIXES = ['/icons/', '/backgrounds/', '/sounds/'];
const ASSET_FILES = ['/site.webmanifest', '/favicon.ico', '/apple-touch-icon.png'];
const LEGACY_WALLPAPER_URLS = [
  '/backgrounds/orbit-default.jpg',
  '/backgrounds/orbitos-default.jpg',
  '/backgrounds/orbit-default1.jpg',
];

async function pruneLegacyWallpapers() {
  const cache = await caches.open(ASSET_CACHE);
  await Promise.all(
    LEGACY_WALLPAPER_URLS.map((url) => cache.delete(url).catch(() => false)),
  );
}

// Pages whose JS/CSS bundles are cached at install time, so they still
// hydrate (and their buttons work) when first opened offline.
const PRECACHE_PAGES = ['/', OFFLINE_URL];

/**
 * The /_next/static files a prerendered page loads, read from its HTML.
 * Pure, so it can be unit tested.
 */
function bundleUrlsFrom(html) {
  const urls = new Set();
  for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
    urls.add(match[1]);
  }
  return [...urls];
}

async function precacheBundles(shellCache) {
  const staticCache = await caches.open(STATIC_CACHE);
  for (const page of PRECACHE_PAGES) {
    const response = await shellCache.match(page);
    if (!response) continue;
    const urls = bundleUrlsFrom(await response.text());
    // Best effort: a missing bundle should not block the install.
    await Promise.all(
      urls.map((url) => staticCache.add(url).catch(() => undefined)),
    );
  }
}

/**
 * Decide how a request is handled. Pure, so it can be unit tested.
 * @returns {'bypass'|'page'|'static'|'asset'}
 */
function strategyFor(request, origin) {
  if (request.method !== 'GET') return 'bypass';

  const url = new URL(request.url);
  if (url.origin !== origin) return 'bypass';

  const path = url.pathname;
  // Account data and live collaboration: always the network, never stored.
  if (path.startsWith('/api/') || path.startsWith('/socket.io')) {
    return 'bypass';
  }
  if (path === '/sw.js') return 'bypass';

  if (request.mode === 'navigate') return 'page';
  if (path.startsWith('/_next/static/')) return 'static';
  if (
    ASSET_FILES.includes(path) ||
    ASSET_PREFIXES.some((prefix) => path.startsWith(prefix))
  ) {
    return 'asset';
  }
  // Anything else (data routes, dev files…) goes straight to the network.
  return 'bypass';
}

async function cacheIfOk(cacheName, request, response) {
  // Opaque, redirected and error responses are not worth keeping.
  if (response && response.ok && response.type === 'basic' && !response.redirected) {
    const cache = await caches.open(cacheName);
    await cache.put(request, response.clone());
  }
  return response;
}

async function handlePage(request) {
  try {
    const response = await fetch(request);
    return await cacheIfOk(SHELL_CACHE, request, response);
  } catch (error) {
    const cached =
      (await caches.match(request, { ignoreSearch: true })) ||
      (await caches.match(OFFLINE_URL));
    if (cached) return cached;
    throw error;
  }
}

async function handleStatic(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  return cacheIfOk(STATIC_CACHE, request, response);
}

async function handleAsset(request, event) {
  const cached = await caches.match(request);
  const refresh = fetch(request)
    .then((response) => cacheIfOk(ASSET_CACHE, request, response))
    .catch(() => undefined);
  if (cached) {
    event.waitUntil(refresh);
    return cached;
  }
  const response = await refresh;
  return response || Response.error();
}

// Only wire the listeners inside a real service worker, not when Jest loads
// this file to test strategyFor().
if (
  typeof ServiceWorkerGlobalScope !== 'undefined' &&
  self instanceof ServiceWorkerGlobalScope
) {
  self.addEventListener('install', (event) => {
    event.waitUntil(
      caches.open(SHELL_CACHE).then(async (cache) => {
        await cache.addAll(PRECACHE_URLS);
        await precacheBundles(cache);
      }),
    );
    // No skipWaiting() here: the page asks the user first (see SKIP_WAITING).
  });

  self.addEventListener('activate', (event) => {
    const keep = [SHELL_CACHE, STATIC_CACHE, ASSET_CACHE];
    event.waitUntil(
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter((key) => key.startsWith(PREFIX) && !keep.includes(key))
              .map((key) => caches.delete(key)),
          ),
        )
        .then(() => pruneLegacyWallpapers())
        .then(() => self.clients.claim()),
    );
  });

  self.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
  });

  self.addEventListener('fetch', (event) => {
    const strategy = strategyFor(event.request, self.location.origin);
    if (strategy === 'page') event.respondWith(handlePage(event.request));
    else if (strategy === 'static') event.respondWith(handleStatic(event.request));
    else if (strategy === 'asset') event.respondWith(handleAsset(event.request, event));
    // 'bypass': no respondWith, the browser handles the request as usual.
  });
}

// Exposed for the Jest tests only; ignored by the browser.
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    strategyFor,
    bundleUrlsFrom,
    PRECACHE_URLS,
    LEGACY_WALLPAPER_URLS,
    pruneLegacyWallpapers,
  };
}

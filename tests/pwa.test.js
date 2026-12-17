// tests/pwa.test.js
//
// PWA support (#112): which requests the service worker may cache, how the
// page announces a new version, and the offline start of the desktop.

import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import { registerServiceWorker, shouldRegister } from '@/lib/pwa';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { clearSessionCache } from '@/lib/session';

const {
  strategyFor,
  bundleUrlsFrom,
  PRECACHE_URLS,
  LEGACY_WALLPAPER_URLS,
  pruneLegacyWallpapers,
} = require('../public/sw.js');

const ORIGIN = 'https://orbitos.example';
const req = (
  path,
  { method = 'GET', mode = 'cors', origin = ORIGIN } = {},
) => ({
  url: `${origin}${path}`,
  method,
  mode,
});

describe('service worker routing', () => {
  it('never handles API or socket traffic, so account data is never cached', () => {
    expect(strategyFor(req('/api/auth/me'), ORIGIN)).toBe('bypass');
    expect(strategyFor(req('/api/files?id=1'), ORIGIN)).toBe('bypass');
    expect(strategyFor(req('/socket.io/?EIO=4'), ORIGIN)).toBe('bypass');
    // Even when the API is opened as a page.
    expect(strategyFor(req('/api/auth/me', { mode: 'navigate' }), ORIGIN)).toBe(
      'bypass',
    );
  });

  it('ignores writes, other origins and the worker script itself', () => {
    expect(
      strategyFor(req('/', { method: 'POST', mode: 'navigate' }), ORIGIN),
    ).toBe('bypass');
    expect(
      strategyFor(
        req('/icons/a.png', { origin: 'https://cdn.example' }),
        ORIGIN,
      ),
    ).toBe('bypass');
    expect(strategyFor(req('/sw.js?v=1'), ORIGIN)).toBe('bypass');
  });

  it('sends pages, hashed bundles and static assets to the right cache', () => {
    expect(strategyFor(req('/', { mode: 'navigate' }), ORIGIN)).toBe('page');
    expect(strategyFor(req('/auth', { mode: 'navigate' }), ORIGIN)).toBe(
      'page',
    );
    expect(
      strategyFor(req('/_next/static/chunks/main-abc123.js'), ORIGIN),
    ).toBe('static');
    expect(strategyFor(req('/icons/apps/notes.svg'), ORIGIN)).toBe('asset');
    expect(strategyFor(req('/backgrounds/orbit-default.webp'), ORIGIN)).toBe(
      'asset',
    );
    expect(strategyFor(req('/site.webmanifest'), ORIGIN)).toBe('asset');
  });

  it('precaches the shell and offline page but no wallpapers', () => {
    expect(PRECACHE_URLS).toEqual(expect.arrayContaining(['/', '/offline']));
    expect(PRECACHE_URLS.some((url) => url.startsWith('/backgrounds/'))).toBe(
      false,
    );
    expect(PRECACHE_URLS.some((url) => url.startsWith('/api/'))).toBe(false);
  });
});

describe('bundleUrlsFrom', () => {
  it('lists the JS and CSS a prerendered page needs, once each', () => {
    const html =
      '<link rel="stylesheet" href="/_next/static/css/a1.css"/>' +
      '<script src="/_next/static/chunks/main-b2.js" defer></script>' +
      '<script src="/_next/static/chunks/main-b2.js" defer></script>' +
      '<link rel="icon" href="/favicon.ico"/>' +
      '<script src="https://cdn.example/x.js"></script>';
    expect(bundleUrlsFrom(html)).toEqual([
      '/_next/static/css/a1.css',
      '/_next/static/chunks/main-b2.js',
    ]);
  });
});

describe('pruneLegacyWallpapers', () => {
  it('deletes only the legacy JPG wallpaper keys from orbitos-assets and keeps other assets', async () => {
    const cachedKeys = new Set([
      ...LEGACY_WALLPAPER_URLS,
      '/backgrounds/orbit-default.webp',
      '/icons/apps/notes.svg',
    ]);
    const mockCache = {
      delete: jest.fn(async (key) => cachedKeys.delete(key)),
    };
    global.caches = {
      open: jest.fn(async () => mockCache),
    };

    try {
      await pruneLegacyWallpapers();
      expect(global.caches.open).toHaveBeenCalledWith('orbitos-assets');
      for (const legacyUrl of LEGACY_WALLPAPER_URLS) {
        expect(cachedKeys.has(legacyUrl)).toBe(false);
      }
      expect(cachedKeys.has('/backgrounds/orbit-default.webp')).toBe(true);
      expect(cachedKeys.has('/icons/apps/notes.svg')).toBe(true);
    } finally {
      delete global.caches;
    }
  });
});

describe('shouldRegister', () => {
  it('only registers in production builds with service worker support', () => {
    expect(shouldRegister('production', { serviceWorker: {} })).toBe(true);
    expect(shouldRegister('development', { serviceWorker: {} })).toBe(false);
    expect(shouldRegister('production', {})).toBe(false);
  });
});

// Minimal stand-ins for ServiceWorkerContainer / Registration / ServiceWorker.
function emitter(base = {}) {
  const listeners = {};
  return Object.assign(base, {
    addEventListener: (type, fn) => {
      (listeners[type] = listeners[type] || []).push(fn);
    },
    emit: (type) => (listeners[type] || []).forEach((fn) => fn()),
  });
}

function setup({ controller = {}, waiting = null } = {}) {
  const registration = emitter({ waiting, installing: null });
  const container = emitter({
    controller,
    register: jest.fn().mockResolvedValue(registration),
  });
  const location = { reload: jest.fn() };
  const onUpdate = jest.fn();
  return { registration, container, location, onUpdate };
}

const worker = () => emitter({ state: 'installing', postMessage: jest.fn() });

describe('registerServiceWorker', () => {
  it('registers a versioned script so each deploy installs a new worker', async () => {
    const { container, location, onUpdate } = setup();
    await registerServiceWorker({
      buildId: 'abc 123',
      onUpdate,
      container,
      location,
    });
    expect(container.register).toHaveBeenCalledWith('/sw.js?v=abc%20123', {
      scope: '/',
    });
  });

  it('stays quiet on the very first install', async () => {
    const { registration, container, location, onUpdate } = setup({
      controller: null,
    });
    await registerServiceWorker({
      buildId: '1',
      onUpdate,
      container,
      location,
    });
    const next = worker();
    registration.installing = next;
    registration.emit('updatefound');
    next.state = 'installed';
    next.emit('statechange');
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it('does not reload when the first worker takes control', async () => {
    // clients.claim() on the first visit fires controllerchange; reloading
    // then would wipe whatever the visitor had started typing.
    const { container, location, onUpdate } = setup({ controller: null });
    await registerServiceWorker({
      buildId: '1',
      onUpdate,
      container,
      location,
    });
    container.controller = {};
    container.emit('controllerchange');
    expect(location.reload).not.toHaveBeenCalled();
  });

  it('reloads a tab when an update accepted in another tab takes over', async () => {
    // The new worker's activate step deletes the old build's caches, so a
    // tab left on the old code would fail to load its code-split chunks.
    const { container, location, onUpdate } = setup();
    await registerServiceWorker({
      buildId: '2',
      onUpdate,
      container,
      location,
    });
    container.emit('controllerchange');
    container.emit('controllerchange');
    expect(location.reload).toHaveBeenCalledTimes(1);
  });

  it('reloads on the next update once the first worker has taken control', async () => {
    const { container, location, onUpdate } = setup({ controller: null });
    await registerServiceWorker({
      buildId: '1',
      onUpdate,
      container,
      location,
    });
    container.controller = {};
    container.emit('controllerchange');
    expect(location.reload).not.toHaveBeenCalled();

    container.emit('controllerchange');
    expect(location.reload).toHaveBeenCalledTimes(1);
  });

  it('offers the update, activates it on demand and reloads once', async () => {
    const { registration, container, location, onUpdate } = setup();
    await registerServiceWorker({
      buildId: '2',
      onUpdate,
      container,
      location,
    });

    const next = worker();
    registration.installing = next;
    registration.emit('updatefound');
    next.state = 'installed';
    next.emit('statechange');

    expect(onUpdate).toHaveBeenCalledTimes(1);
    const applyUpdate = onUpdate.mock.calls[0][0];
    applyUpdate();
    expect(next.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });

    container.emit('controllerchange');
    container.emit('controllerchange');
    expect(location.reload).toHaveBeenCalledTimes(1);
  });

  it('offers an update that was already waiting when the page opened', async () => {
    const waiting = worker();
    const { container, location, onUpdate } = setup({ waiting });
    await registerServiceWorker({
      buildId: '3',
      onUpdate,
      container,
      location,
    });
    expect(onUpdate).toHaveBeenCalledTimes(1);
  });
});

function AuthProbe() {
  const { isLoading, isAuthenticated, isOffline, retryAuth } = useAuth();
  if (isLoading) return <p>loading</p>;
  return (
    <div>
      <p>
        {isOffline ? 'offline' : isAuthenticated ? 'signed-in' : 'signed-out'}
      </p>
      <button type="button" onClick={retryAuth}>
        retry
      </button>
    </div>
  );
}

describe('starting without a network', () => {
  const originalFetch = global.fetch;

  beforeEach(() => clearSessionCache());
  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('reports offline instead of signed out when the session check cannot connect', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new TypeError('Failed to fetch'));
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );
    expect(await screen.findByText('offline')).toBeInTheDocument();
  });

  it('still reports signed out on a real 401', async () => {
    global.fetch = jest
      .fn()
      .mockResolvedValue({ ok: false, status: 401, json: async () => ({}) });
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );
    expect(await screen.findByText('signed-out')).toBeInTheDocument();
  });

  it('signs back in when the network returns', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'));
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );
    expect(await screen.findByText('offline')).toBeInTheDocument();

    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ user: { id: 'u1', username: 'ada' } }),
    });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() =>
      expect(screen.getByText('signed-in')).toBeInTheDocument(),
    );
  });

  it('retries on demand', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ user: { id: 'u1', username: 'ada' } }),
      });
    render(
      <AuthProvider>
        <AuthProbe />
      </AuthProvider>,
    );
    fireEvent.click(await screen.findByText('retry'));
    await waitFor(() =>
      expect(screen.getByText('signed-in')).toBeInTheDocument(),
    );
  });
});

const mockShowNotification = jest.fn();
jest.mock('@/system/services/NotificationRegistry', () => ({
  ...jest.requireActual('@/system/services/NotificationRegistry'),
  useNotification: () => ({ showNotification: mockShowNotification }),
}));
jest.mock('@/context/I18nContext', () => ({
  ...jest.requireActual('@/context/I18nContext'),
  useI18n: () => ({ t: (key) => key }),
}));

describe('PwaManager', () => {
  // Imported here so the mocks above apply.
  const PwaManager = require('@/components/PwaManager').default;

  beforeEach(() => mockShowNotification.mockClear());

  it('tells the user when the network drops and when it comes back', () => {
    render(<PwaManager />);
    act(() => {
      window.dispatchEvent(new Event('offline'));
    });
    expect(mockShowNotification).toHaveBeenLastCalledWith(
      'pwa.offlineToast',
      'warning',
      8000,
    );
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mockShowNotification).toHaveBeenLastCalledWith(
      'pwa.onlineToast',
      'success',
      4000,
    );
  });

  it('does not register a service worker outside production', () => {
    const register = jest.fn();
    Object.defineProperty(navigator, 'serviceWorker', {
      configurable: true,
      value: { register },
    });
    render(<PwaManager />);
    expect(register).not.toHaveBeenCalled();
    delete navigator.serviceWorker;
  });
});

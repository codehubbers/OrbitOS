// Tests for the lock screen (#98): server-side password check, the overlay
// and the Ctrl+Alt+L shortcut.
import React from 'react';
import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react';
import jwt from 'jsonwebtoken';
import verifyPassword, {
  UNLOCK_IP_LIMIT,
  UNLOCK_LIMIT,
} from '@/pages/api/auth/verify-password';
import LockScreen from '@/components/LockScreen';
import useLockScreen, {
  LOCK_STORAGE_KEY,
  isLockShortcut,
} from '@/hooks/useLockScreen';
import { LockProvider, useLock } from '@/context/LockContext';
import { AuthError } from '@/lib/authErrors';
import User from '@/models/User';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  hasLocalAdminSession: jest.fn(() => false),
  verifyToken: jest.fn().mockResolvedValue({ _id: 'user-1' }),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));

const response = () => {
  const res = {
    statusCode: 200,
    setHeader: jest.fn(),
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body) => {
      res.body = body;
      return res;
    }),
  };
  return res;
};

let ipCounter = 0;
// Each request gets its own client IP unless a test passes one, so the
// rate-limit buckets (kept for the whole module) don't leak between tests.
const freshIp = () => `198.51.100.${++ipCounter}`;
// An unsigned session token is enough here: verifyToken is mocked, and the
// limiter only reads the userId to pick a bucket.
const tokenFor = (userId) => jwt.sign({ userId }, 'test-secret');

const post = (body, { ip = freshIp(), userId } = {}) => ({
  method: 'POST',
  body,
  headers: {},
  cookies: userId ? { token: tokenFor(userId) } : {},
  socket: { remoteAddress: ip },
});

describe('POST /api/auth/verify-password', () => {
  beforeEach(() => jest.clearAllMocks());

  it('unlocks when bcrypt says the password matches', async () => {
    const comparePassword = jest.fn().mockResolvedValue(true);
    User.findById.mockResolvedValue({ comparePassword });
    const res = response();
    await verifyPassword(post({ password: 'right' }), res);
    expect(User.findById).toHaveBeenCalledWith('user-1');
    expect(comparePassword).toHaveBeenCalledWith('right');
    expect(res.body).toEqual({ ok: true });
  });

  it('returns 401 for a wrong password', async () => {
    User.findById.mockResolvedValue({
      comparePassword: jest.fn().mockResolvedValue(false),
    });
    const res = response();
    await verifyPassword(post({ password: 'wrong' }), res);
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Wrong password' });
  });

  it('returns 401 when the session is missing', async () => {
    const { verifyToken } = jest.requireMock('@/lib/auth');
    verifyToken.mockRejectedValueOnce(new AuthError('No token provided'));
    const res = response();
    await verifyPassword(post({ password: 'x' }), res);
    expect(res.statusCode).toBe(401);
    expect(User.findById).not.toHaveBeenCalled();
  });

  it.each([undefined, '', { $ne: null }, 'x'.repeat(129)])(
    'returns 400 for password %p',
    async (password) => {
      const res = response();
      await verifyPassword(post({ password }), res);
      expect(res.statusCode).toBe(400);
    },
  );

  it('unlocks the local dev admin without touching the database', async () => {
    const { hasLocalAdminSession } = jest.requireMock('@/lib/auth');
    const dbConnect = jest.requireMock('@/lib/mongodb').default;
    hasLocalAdminSession.mockReturnValueOnce(true);
    const res = response();
    await verifyPassword(post({ password: 'anything' }), res);
    expect(res.body).toEqual({ ok: true });
    expect(dbConnect).not.toHaveBeenCalled();
  });

  it('unlocks the local dev admin with no password at all', async () => {
    const { hasLocalAdminSession } = jest.requireMock('@/lib/auth');
    hasLocalAdminSession.mockReturnValueOnce(true);
    const res = response();
    await verifyPassword(post({}), res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('only accepts POST', async () => {
    const res = response();
    await verifyPassword({ method: 'GET', headers: {} }, res);
    expect(res.statusCode).toBe(405);
  });
});

describe('verify-password rate limit', () => {
  const wrongPassword = () =>
    User.findById.mockResolvedValue({
      comparePassword: jest.fn().mockResolvedValue(false),
    });
  const rightPassword = () =>
    User.findById.mockResolvedValue({
      comparePassword: jest.fn().mockResolvedValue(true),
    });
  const attempt = async (password, options) => {
    const res = response();
    await verifyPassword(post({ password }, options), res);
    return res;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    jest.requireMock('@/lib/auth').hasLocalAdminSession.mockReturnValue(false);
  });

  it(`answers 429 after ${UNLOCK_LIMIT.max} wrong passwords`, async () => {
    wrongPassword();
    const who = { ip: freshIp(), userId: 'user-1' };
    for (let i = 0; i < UNLOCK_LIMIT.max; i++) {
      expect((await attempt('guess', who)).statusCode).toBe(401);
    }

    const blocked = await attempt('guess', who);
    expect(blocked.statusCode).toBe(429);
    expect(blocked.body.error).toBe(
      'Too many attempts. Please wait and try again.',
    );
    expect(blocked.setHeader).toHaveBeenCalledWith(
      'Retry-After',
      expect.any(String),
    );
    // Blocked requests never reach bcrypt.
    const checks = User.findById.mock.calls.length;
    rightPassword();
    expect((await attempt('right', who)).statusCode).toBe(429);
    expect(User.findById.mock.calls.length).toBe(checks);
  });

  it('starts counting again after a correct password', async () => {
    const who = { ip: freshIp(), userId: 'user-1' };
    wrongPassword();
    for (let i = 0; i < UNLOCK_LIMIT.max - 1; i++) {
      await attempt('guess', who);
    }
    rightPassword();
    expect((await attempt('right', who)).statusCode).toBe(200);

    wrongPassword();
    for (let i = 0; i < UNLOCK_LIMIT.max; i++) {
      expect((await attempt('guess', who)).statusCode).toBe(401);
    }
  });

  it("doesn't lock out another account on the same network", async () => {
    const ip = freshIp();
    wrongPassword();
    for (let i = 0; i <= UNLOCK_LIMIT.max; i++) {
      await attempt('guess', { ip, userId: 'user-1' });
    }
    expect((await attempt('guess', { ip, userId: 'user-1' })).statusCode).toBe(
      429,
    );

    rightPassword();
    expect((await attempt('right', { ip, userId: 'user-2' })).statusCode).toBe(
      200,
    );
  });

  it(`caps one IP at ${UNLOCK_IP_LIMIT.max} wrong passwords across sessions`, async () => {
    const ip = freshIp();
    wrongPassword();
    // A few failures per session, never reaching the per-session limit.
    for (let i = 0; i < UNLOCK_IP_LIMIT.max; i++) {
      const userId = `user-${Math.floor(i / (UNLOCK_LIMIT.max - 1))}`;
      expect((await attempt('guess', { ip, userId })).statusCode).toBe(401);
    }
    expect(
      (await attempt('guess', { ip, userId: 'fresh-user' })).statusCode,
    ).toBe(429);
  });

  it('never counts successful unlocks against the IP', async () => {
    const ip = freshIp();
    rightPassword();
    for (let i = 0; i < UNLOCK_IP_LIMIT.max + 5; i++) {
      expect(
        (await attempt('right', { ip, userId: 'user-1' })).statusCode,
      ).toBe(200);
    }
  });
});

describe('LockScreen', () => {
  const user = { displayName: 'Ada Lovelace', avatar: null };

  afterEach(() => {
    delete global.fetch;
  });

  it('shows the name and unlocks after the server accepts the password', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const onUnlock = jest.fn();
    render(<LockScreen user={user} onUnlock={onUnlock} />);

    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'secret' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    await waitFor(() => expect(onUnlock).toHaveBeenCalled());
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/verify-password',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({ password: 'secret' }),
      }),
    );
  });

  it('stays locked and shows an error for a wrong password', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ error: 'Wrong password' }),
    });
    const onUnlock = jest.fn();
    render(<LockScreen user={user} onUnlock={onUnlock} />);

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'nope' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Wrong password. Try again.',
    );
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('puts the cursor back in the field after a wrong password', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({}),
    });
    render(<LockScreen user={user} onUnlock={jest.fn()} />);
    const field = screen.getByLabelText('Password');
    expect(field).toHaveFocus();

    fireEvent.change(field, { target: { value: 'nope' } });
    // Clicking the button moves focus there in a browser.
    screen.getByRole('button', { name: 'Unlock' }).focus();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    await screen.findByRole('alert');
    await waitFor(() => expect(field).toHaveFocus());
  });

  it('stays locked and shows an error for exceeding allowed attempts', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 429,
      json: async () => ({ error: 'Too many attempts' }),
    });
    const onUnlock = jest.fn();
    render(<LockScreen user={user} onUnlock={onUnlock} />);

    fireEvent.change(screen.getByLabelText('Password'), {
      target: { value: 'nope' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait and try again.',
    );
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('shows "Too many attempts" when the real endpoint rate limits', async () => {
    // fetch goes straight to the API route, so this checks the 429 the
    // server really sends, not a hand-written one.
    const who = { ip: freshIp(), userId: 'user-1' };
    User.findById.mockResolvedValue({
      comparePassword: jest.fn().mockResolvedValue(false),
    });
    global.fetch = jest.fn(async (_url, options) => {
      const res = response();
      await verifyPassword(post(JSON.parse(options.body), who), res);
      return {
        ok: res.statusCode < 400,
        status: res.statusCode,
        json: async () => res.body,
      };
    });
    const onUnlock = jest.fn();
    render(<LockScreen user={user} onUnlock={onUnlock} />);

    let tries = 0;
    const tryPassword = async () => {
      tries += 1;
      fireEvent.change(screen.getByLabelText('Password'), {
        target: { value: 'nope' },
      });
      fireEvent.click(screen.getByRole('button', { name: 'Unlock' }));
      // Each try is done once its request was sent and the field cleared.
      await waitFor(() => {
        expect(global.fetch).toHaveBeenCalledTimes(tries);
        expect(screen.getByLabelText('Password')).toHaveValue('');
      });
    };

    for (let i = 0; i < UNLOCK_LIMIT.max; i++) {
      await tryPassword();
      expect(screen.getByRole('alert')).toHaveTextContent('Wrong password');
    }
    await tryPassword();

    expect(screen.getByRole('alert')).toHaveTextContent(
      'Too many attempts. Please wait and try again.',
    );
    expect(global.fetch).toHaveBeenCalledTimes(UNLOCK_LIMIT.max + 1);
    expect(onUnlock).not.toHaveBeenCalled();
  });

  it('lets the local dev admin unlock with Enter and no password field', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const onUnlock = jest.fn();
    const localAdmin = {
      _id: '000000000000000000000000',
      username: 'local-admin',
      displayName: 'Local Admin',
    };
    render(<LockScreen user={localAdmin} onUnlock={onUnlock} />);

    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Unlock' });
    expect(button).toHaveFocus();
    fireEvent.click(button);

    await waitFor(() => expect(onUnlock).toHaveBeenCalled());
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/verify-password',
      expect.objectContaining({ body: JSON.stringify({}) }),
    );
  });

  it('recognises the local dev admin after a reload when /api/auth/me returns user.id without _id', async () => {
    global.fetch = jest.fn().mockResolvedValue({ ok: true, status: 200 });
    const onUnlock = jest.fn();
    const { rerender } = render(<LockScreen user={null} onUnlock={onUnlock} />);

    // Hydrates asynchronously from GET /api/auth/me, which returns `id` (no `_id`).
    rerender(
      <LockScreen
        user={{
          id: '000000000000000000000000',
          username: 'local-admin',
          displayName: 'Local Admin',
        }}
        onUnlock={onUnlock}
      />,
    );

    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    const button = screen.getByRole('button', { name: 'Unlock' });
    expect(button).toHaveFocus();
    fireEvent.click(button);

    await waitFor(() => expect(onUnlock).toHaveBeenCalled());
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/auth/verify-password',
      expect.objectContaining({ body: JSON.stringify({}) }),
    );
  });
});

describe('useLockScreen', () => {
  beforeEach(() => window.sessionStorage.clear());

  it('recognises Ctrl+Alt+L and the Mac alias Cmd+Ctrl+L', () => {
    expect(isLockShortcut({ ctrlKey: true, altKey: true, key: 'l' })).toBe(
      true,
    );
    expect(isLockShortcut({ ctrlKey: true, metaKey: true, key: 'l' })).toBe(
      true,
    );
    expect(isLockShortcut({ ctrlKey: true, altKey: false, key: 'l' })).toBe(
      false,
    );
    expect(isLockShortcut({ metaKey: true, key: 'l' })).toBe(false);
    expect(
      isLockShortcut({ ctrlKey: true, altKey: true, shiftKey: true, key: 'L' }),
    ).toBe(false);
  });

  it('works when macOS turns Option+L into "¬" (falls back to key code)', () => {
    expect(
      isLockShortcut({ ctrlKey: true, altKey: true, key: '¬', code: 'KeyL' }),
    ).toBe(true);
    expect(
      isLockShortcut({ ctrlKey: true, metaKey: true, key: '¬', code: 'KeyL' }),
    ).toBe(true);
  });

  it('ignores AltGr+L on layouts where it types a letter ("ł")', () => {
    // Windows reports AltGr as Ctrl+Alt; Polish AltGr+L types "ł".
    expect(
      isLockShortcut({ ctrlKey: true, altKey: true, key: 'ł', code: 'KeyL' }),
    ).toBe(false);
    // Dvorak: the KeyL position types "n".
    expect(
      isLockShortcut({ ctrlKey: true, altKey: true, key: 'n', code: 'KeyL' }),
    ).toBe(false);
  });

  it('locks on the shortcut and survives a reload', () => {
    const { result } = renderHook(() => useLockScreen());
    expect(result.current.locked).toBe(false);

    act(() => {
      fireEvent.keyDown(window, { key: 'l', ctrlKey: true, altKey: true });
    });
    expect(result.current.locked).toBe(true);
    expect(window.sessionStorage.getItem(LOCK_STORAGE_KEY)).toBe('1');

    // A new mount (page reload) reads the stored state.
    const reloaded = renderHook(() => useLockScreen());
    expect(reloaded.result.current.locked).toBe(true);

    act(() => reloaded.result.current.unlock());
    expect(window.sessionStorage.getItem(LOCK_STORAGE_KEY)).toBeNull();
  });

  it('does nothing while signed out', () => {
    const { result } = renderHook(() => useLockScreen({ enabled: false }));
    act(() => {
      fireEvent.keyDown(window, { key: 'l', ctrlKey: true, altKey: true });
    });
    expect(result.current.locked).toBe(false);
  });
});

describe('useLockScreen idle timeout', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.sessionStorage.clear();
  });

  afterEach(() => jest.useRealTimers());

  it('locks after the configured idle time (default 10 min)', () => {
    const { result } = renderHook(() => useLockScreen());
    act(() => jest.advanceTimersByTime(10 * 60 * 1000 - 1000));
    expect(result.current.locked).toBe(false);
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.locked).toBe(true);
  });

  it('activity resets the countdown', () => {
    const { result } = renderHook(() => useLockScreen({ idleMinutes: 10 }));

    act(() => jest.advanceTimersByTime(9 * 60 * 1000));
    // 9 minutes in, the user moves the mouse — the countdown starts over.
    // (The listener is throttled at 5s, and 9 minutes clears that easily.)
    act(() => {
      fireEvent.pointerDown(window);
      jest.advanceTimersByTime(9 * 60 * 1000);
    });
    expect(result.current.locked).toBe(false);

    act(() => jest.advanceTimersByTime(60 * 1000));
    expect(result.current.locked).toBe(true);
  });

  it('never locks when idleMinutes is 0 ("Never" in Settings)', () => {
    const { result } = renderHook(() => useLockScreen({ idleMinutes: 0 }));
    act(() => jest.advanceTimersByTime(2 * 60 * 60 * 1000));
    expect(result.current.locked).toBe(false);
  });

  it('stays idle (no double lock) while the screen is already locked', () => {
    const { result } = renderHook(() => useLockScreen({ idleMinutes: 10 }));
    act(() => result.current.lock());
    // Time passes while locked; unlocking afterwards must not instantly
    // re-lock from a stale timer.
    act(() => jest.advanceTimersByTime(30 * 60 * 1000));
    act(() => result.current.unlock());
    expect(result.current.locked).toBe(false);
    // The fresh countdown starts after the unlock.
    act(() => jest.advanceTimersByTime(10 * 60 * 1000 - 1000));
    expect(result.current.locked).toBe(false);
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.locked).toBe(true);
  });
});

describe('LockProvider', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    window.sessionStorage.clear();
  });

  afterEach(() => jest.useRealTimers());

  const withProvider = (props) => {
    const Wrapper = ({ children }) => (
      <LockProvider {...props}>{children}</LockProvider>
    );
    Wrapper.displayName = 'LockProviderWrapper';
    return Wrapper;
  };

  it('passes the Settings → Security idle time to the lock', () => {
    const { result } = renderHook(() => useLock(), {
      wrapper: withProvider({ enabled: true, idleMinutes: 2 }),
    });
    act(() => jest.advanceTimersByTime(2 * 60 * 1000 - 1000));
    expect(result.current.locked).toBe(false);
    act(() => jest.advanceTimersByTime(1000));
    expect(result.current.locked).toBe(true);
  });

  it('never locks on idle when the user picked "Never"', () => {
    const { result } = renderHook(() => useLock(), {
      wrapper: withProvider({ enabled: true, idleMinutes: 0 }),
    });
    act(() => jest.advanceTimersByTime(2 * 60 * 60 * 1000));
    expect(result.current.locked).toBe(false);
  });
});

// App install / uninstall use the shared session check, so expired or
// revoked sessions (e.g. after a password change, #142) are rejected.
import installHandler from '@/pages/api/apps/install';
import uninstallHandler from '@/pages/api/apps/uninstall';
import jwt from 'jsonwebtoken';
import { AuthError } from '@/lib/authErrors';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  hasLocalAdminSession: jest.fn(() => false),
  verifyToken: jest.fn(),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn(), findByIdAndUpdate: jest.fn() },
}));

const auth = jest.requireMock('@/lib/auth');
const dbConnect = jest.requireMock('@/lib/mongodb').default;
const User = jest.requireMock('@/models/User').default;

const response = () => {
  const res = {
    statusCode: 200,
    body: undefined,
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((data) => {
      res.body = data;
      return res;
    }),
  };
  return res;
};

// A correctly signed token, so these tests would catch a route that only
// checks the signature and skips the shared session check.
process.env.JWT_SECRET = 'test-secret';
const token = jwt.sign({ userId: 'user-1' }, 'test-secret');

const call = async (handler, body, method = 'POST') => {
  const res = response();
  await handler({ method, body, headers: {}, cookies: { token } }, res);
  return res;
};

const manifest = { name: 'Clock', version: '1.1.0' };
const install = (overrides = {}) => ({
  appId: 'clock',
  manifest,
  downloadUrl: 'https://example.com/clock.zip',
  ...overrides,
});

const storedUser = (installedApps = []) => ({
  _id: 'user-1',
  installedApps,
  save: jest.fn(),
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  auth.hasLocalAdminSession.mockReturnValue(false);
  auth.verifyToken.mockResolvedValue({ _id: 'user-1' });
});

describe.each([
  ['install', installHandler, install()],
  ['uninstall', uninstallHandler, { appId: 'clock' }],
])('POST /api/apps/%s session handling', (_name, handler, body) => {
  it('returns 401 without a session', async () => {
    auth.verifyToken.mockRejectedValueOnce(new AuthError('No token provided'));
    expect((await call(handler, body)).statusCode).toBe(401);
  });

  it('returns 401 for a session ended by a password change', async () => {
    auth.verifyToken.mockRejectedValueOnce(
      new AuthError('Session ended after a password change'),
    );
    expect((await call(handler, body)).statusCode).toBe(401);
    expect(User.findById).not.toHaveBeenCalled();
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('returns 401, not 500, for an expired token', async () => {
    const expired = new Error('jwt expired');
    expired.name = 'TokenExpiredError';
    auth.verifyToken.mockRejectedValueOnce(expired);
    expect((await call(handler, body)).statusCode).toBe(401);
  });

  it('returns 503 when the database is unavailable', async () => {
    dbConnect.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    expect((await call(handler, body)).statusCode).toBe(503);
  });

  it('answers the local admin without touching the database', async () => {
    auth.hasLocalAdminSession.mockReturnValueOnce(true);
    const res = await call(handler, body);
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/local admin/);
    expect(dbConnect).not.toHaveBeenCalled();
  });

  it('only accepts POST', async () => {
    expect((await call(handler, body, 'GET')).statusCode).toBe(405);
  });
});

describe('POST /api/apps/install', () => {
  it('adds a new app to the signed-in user', async () => {
    const user = storedUser();
    User.findById.mockResolvedValueOnce(user);

    const res = await call(installHandler, install());

    expect(res.statusCode).toBe(200);
    expect(User.findById).toHaveBeenCalledWith('user-1');
    expect(user.installedApps).toEqual([
      expect.objectContaining({
        appId: 'clock',
        manifest,
        downloadUrl: 'https://example.com/clock.zip',
      }),
    ]);
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  it('updates a reinstalled app and drops older duplicates', async () => {
    const user = storedUser([
      { appId: 'clock', manifest: { v: 1 }, installedAt: '2026-01-01' },
      { appId: 'clock', manifest: { v: 2 }, installedAt: '2026-02-01' },
      { appId: 'notes', manifest: { v: 1 }, installedAt: '2026-01-01' },
    ]);
    User.findById.mockResolvedValueOnce(user);

    await call(installHandler, install());

    expect(user.installedApps.map((a) => a.appId)).toEqual(['clock', 'notes']);
    expect(user.installedApps[0].manifest).toEqual(manifest);
  });

  it.each([
    ['a missing appId', install({ appId: undefined })],
    ['an object appId', install({ appId: { $ne: null } })],
    ['a path-traversal appId', install({ appId: '../etc/passwd' })],
    ['an uppercase appId', install({ appId: 'Clock' })],
    ['an underscore appId', install({ appId: 'my_app' })],
    ['a missing manifest', install({ manifest: undefined })],
    ['a string manifest', install({ manifest: 'nope' })],
    ['a manifest missing version', install({ manifest: { name: 'Clock' } })],
    ['a manifest missing name', install({ manifest: { version: '1.0.0' } })],
    [
      'an oversized manifest name',
      install({ manifest: { name: 'x'.repeat(201), version: '1.0.0' } }),
    ],
    [
      'an oversized manifest version',
      install({ manifest: { name: 'Clock', version: '1'.repeat(65) } }),
    ],
    ['a missing downloadUrl', install({ downloadUrl: '' })],
    [
      'a javascript downloadUrl',
      install({ downloadUrl: 'javascript:alert(1)' }),
    ],
    ['an http downloadUrl', install({ downloadUrl: 'http://example.com/a' })],
    [
      'a downloadUrl with credentials',
      install({ downloadUrl: 'https://user:pass@example.com/a.zip' }),
    ],
    [
      'a localhost downloadUrl',
      install({ downloadUrl: 'https://localhost:3000/a.zip' }),
    ],
    [
      'a private IP downloadUrl',
      install({ downloadUrl: 'https://192.168.1.10/a.zip' }),
    ],
    ['a malformed downloadUrl', install({ downloadUrl: 'not-a-url' })],
  ])('returns 400 for %s', async (_name, body) => {
    const res = await call(installHandler, body);
    expect(res.statusCode).toBe(400);
    expect(auth.verifyToken).not.toHaveBeenCalled();
  });

  it('returns 500 when saving fails', async () => {
    const user = storedUser();
    user.save.mockRejectedValueOnce(new Error('write conflict'));
    User.findById.mockResolvedValueOnce(user);
    expect((await call(installHandler, install())).statusCode).toBe(500);
  });
});

describe('POST /api/apps/uninstall', () => {
  it('removes the app from the signed-in user', async () => {
    const res = await call(uninstallHandler, { appId: 'clock' });
    expect(res.statusCode).toBe(200);
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith('user-1', {
      $pull: { installedApps: { appId: 'clock' } },
    });
  });

  it('refuses an operator object that would remove every app', async () => {
    const res = await call(uninstallHandler, { appId: { $ne: null } });
    expect(res.statusCode).toBe(400);
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('returns 500 when the update fails', async () => {
    User.findByIdAndUpdate.mockRejectedValueOnce(new Error('write conflict'));
    expect((await call(uninstallHandler, { appId: 'clock' })).statusCode).toBe(
      500,
    );
  });
});

// Tests for #142: changing the account password.
import handler, {
  CHANGE_PASSWORD_LIMIT,
} from '@/pages/api/auth/change-password';
import { AuthError } from '@/lib/authErrors';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  generateToken: jest.fn(() => 'fresh-token'),
  hasLocalAdminSession: jest.fn(() => false),
  verifyTokenWithClaims: jest.fn(),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));

const auth = jest.requireMock('@/lib/auth');
const dbConnect = jest.requireMock('@/lib/mongodb').default;
const User = jest.requireMock('@/models/User').default;

const CURRENT = 'old-password';

let ipCounter = 0;
// Each test gets its own IP so rate-limit buckets don't leak between tests.
const freshIp = () => `198.51.100.${++ipCounter}`;

function request(body, { ip = freshIp(), method = 'POST' } = {}) {
  return { method, body, headers: {}, socket: { remoteAddress: ip } };
}

function response() {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader: jest.fn((name, value) => {
      res.headers[name.toLowerCase()] = value;
    }),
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
}

const call = async (req) => {
  const res = response();
  await handler(req, res);
  return res;
};

function storedUser() {
  return {
    _id: 'user-1',
    isActive: true,
    passwordHash: 'hashed-old',
    passwordChangedAt: null,
    comparePassword: jest.fn(async (value) => value === CURRENT),
    save: jest.fn(),
  };
}

const valid = { currentPassword: CURRENT, newPassword: 'brand-new-pass' };

let user;
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  user = storedUser();
  auth.verifyTokenWithClaims.mockResolvedValue({
    user: { _id: 'user-1' },
    claims: {},
  });
  auth.hasLocalAdminSession.mockReturnValue(false);
  User.findById.mockResolvedValue(user);
});

describe('POST /api/auth/change-password', () => {
  it('changes the password and keeps this session signed in', async () => {
    const before = Date.now();
    const res = await call(request(valid));

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ message: 'Password changed' });
    expect(user.comparePassword).toHaveBeenCalledWith(CURRENT);
    // The model's pre-save hook hashes passwordHash on save.
    expect(user.passwordHash).toBe('brand-new-pass');
    expect(user.save).toHaveBeenCalledTimes(1);
    expect(user.passwordChangedAt.getTime()).toBeGreaterThanOrEqual(before);
    expect(auth.generateToken).toHaveBeenCalledWith('user-1');
    const cookie = res.headers['set-cookie'];
    expect(cookie).toMatch(/^token=fresh-token;/);
    // Same 1-day cookie login gives a normal (non-remember-me) session.
    expect(cookie).toMatch(/Max-Age=86400/);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
  });

  it('keeps a "remember me" session at 30 days instead of dropping to 7', async () => {
    auth.verifyTokenWithClaims.mockResolvedValueOnce({
      user: { _id: 'user-1' },
      claims: { rememberMe: true },
    });
    const res = await call(request(valid));

    expect(res.statusCode).toBe(200);
    expect(auth.generateToken).toHaveBeenCalledWith(
      'user-1',
      30 * 24 * 60 * 60,
      { rememberMe: true },
    );
    expect(res.headers['set-cookie']).toMatch(/Max-Age=2592000/);
  });

  it('rejects a wrong current password without saving', async () => {
    const res = await call(
      request({ currentPassword: 'guess', newPassword: 'brand-new-pass' }),
    );

    expect(res.statusCode).toBe(400);
    expect(res.body.details).toEqual([
      { field: 'currentPassword', message: 'Current password is incorrect' },
    ]);
    expect(user.save).not.toHaveBeenCalled();
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it.each([
    [
      'a short new password',
      { currentPassword: CURRENT, newPassword: '12345' },
      'newPassword',
    ],
    [
      'a too long new password',
      { currentPassword: CURRENT, newPassword: 'x'.repeat(129) },
      'newPassword',
    ],
    [
      'the same password again',
      { currentPassword: CURRENT, newPassword: CURRENT },
      'newPassword',
    ],
    [
      'a missing current password',
      { newPassword: 'brand-new-pass' },
      'currentPassword',
    ],
    [
      'an object instead of text',
      { currentPassword: { $ne: null }, newPassword: 'brand-new-pass' },
      'currentPassword',
    ],
  ])('returns 400 for %s', async (_name, body, field) => {
    const res = await call(request(body));

    expect(res.statusCode).toBe(400);
    expect(res.body.details.map((d) => d.field)).toContain(field);
    expect(User.findById).not.toHaveBeenCalled();
  });

  it('returns 401 when not signed in', async () => {
    auth.verifyTokenWithClaims.mockRejectedValueOnce(
      new AuthError('No token provided'),
    );
    const res = await call(request(valid));
    expect(res.statusCode).toBe(401);
    expect(User.findById).not.toHaveBeenCalled();
  });

  it('returns 401 when the account was deactivated', async () => {
    User.findById.mockResolvedValueOnce({ ...user, isActive: false });
    const res = await call(request(valid));
    expect(res.statusCode).toBe(401);
  });

  it('returns 503 when the database is unavailable', async () => {
    dbConnect.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    const res = await call(request(valid));
    expect(res.statusCode).toBe(503);
  });

  it('returns 500, not 401, when saving fails', async () => {
    user.save.mockRejectedValueOnce(new Error('write conflict'));
    const res = await call(request(valid));
    expect(res.statusCode).toBe(500);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('tells the local admin there is no password to change', async () => {
    auth.hasLocalAdminSession.mockReturnValueOnce(true);
    const res = await call(request(valid));
    expect(res.statusCode).toBe(400);
    expect(res.body.error).toMatch(/local admin/i);
    expect(dbConnect).not.toHaveBeenCalled();
  });

  it('only accepts POST', async () => {
    const res = await call(request(valid, { method: 'GET' }));
    expect(res.statusCode).toBe(405);
  });
});

describe('change-password rate limit', () => {
  const wrong = { currentPassword: 'guess', newPassword: 'brand-new-pass' };

  it(`blocks the ${CHANGE_PASSWORD_LIMIT.max + 1}th wrong current password`, async () => {
    const ip = freshIp();
    for (let i = 0; i < CHANGE_PASSWORD_LIMIT.max; i++) {
      expect((await call(request(wrong, { ip }))).statusCode).toBe(400);
    }
    const blocked = await call(request(wrong, { ip }));
    expect(blocked.statusCode).toBe(429);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThan(0);

    // Even the right password is refused until the window ends.
    expect((await call(request(valid, { ip }))).statusCode).toBe(429);
  });

  it('does not count successful changes', async () => {
    const ip = freshIp();
    for (let i = 0; i < CHANGE_PASSWORD_LIMIT.max + 2; i++) {
      user = storedUser();
      User.findById.mockResolvedValue(user);
      expect((await call(request(valid, { ip }))).statusCode).toBe(200);
    }
  });
});

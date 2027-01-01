// Forgot password: request a reset code by email, then set a new
// password with it. The login screen's "Forgot password?" button used
// to do nothing.
import forgotPassword from '@/pages/api/auth/forgot-password';
import resetPassword from '@/pages/api/auth/reset-password';
import { hashResetToken } from '@/lib/passwordReset';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/mailer', () => ({
  sendPasswordResetEmail: jest.fn(async () => true),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findOne: jest.fn() },
}));

const User = jest.requireMock('@/models/User').default;
const mailer = jest.requireMock('@/lib/mailer');

const KNOWN_EMAIL = 'ada@example.com';
const TOKEN = 'a'.repeat(64);

let ipCounter = 0;
// Each test gets its own IP so rate-limit buckets don't leak between tests.
const freshIp = () => `198.51.101.${++ipCounter}`;

function request(body, { ip = freshIp(), method = 'POST' } = {}) {
  return {
    method,
    body,
    headers: { host: 'example.test' },
    socket: { remoteAddress: ip },
  };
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

const call = async (handler, req) => {
  const res = response();
  await handler(req, res);
  return res;
};

// Mongoose queries are thenable and chain .select(); the mocks are too.
const asQuery = (value) => ({
  select: jest.fn(() => Promise.resolve(value)),
  then: (onFulfilled, onRejected) =>
    Promise.resolve(value).then(onFulfilled, onRejected),
});

function storedUser(overrides = {}) {
  return {
    _id: 'user-1',
    email: KNOWN_EMAIL,
    isActive: true,
    passwordHash: 'hashed-old',
    passwordChangedAt: null,
    passwordResetTokenHash: null,
    passwordResetExpiresAt: null,
    save: jest.fn(async function () {
      return this;
    }),
    ...overrides,
  };
}

let users;
let user;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'info').mockImplementation(() => {});
  user = storedUser();
  users = [user];
  User.findOne.mockImplementation((filter) =>
    asQuery(
      users.find(
        (candidate) =>
          (filter.email === undefined || candidate.email === filter.email) &&
          (filter.passwordResetTokenHash === undefined ||
            candidate.passwordResetTokenHash ===
              filter.passwordResetTokenHash) &&
          (filter.isActive === undefined ||
            candidate.isActive === filter.isActive),
      ) ?? null,
    ),
  );
});

afterEach(() => {
  process.env.NODE_ENV = 'test';
});

describe('POST /api/auth/forgot-password', () => {
  it('stores only the hash of the emailed code, with an expiry', async () => {
    const before = Date.now();
    const res = await call(forgotPassword, request({ email: KNOWN_EMAIL }));

    expect(res.statusCode).toBe(200);
    expect(mailer.sendPasswordResetEmail).toHaveBeenCalledTimes(1);
    const [to, token, url] = mailer.sendPasswordResetEmail.mock.calls[0];
    expect(to).toBe(KNOWN_EMAIL);
    expect(token).toMatch(/^[a-f0-9]{64}$/);
    expect(url).toContain(`/auth?resetToken=${token}`);
    // The raw code never lands in the database.
    expect(user.passwordResetTokenHash).toBe(hashResetToken(token));
    expect(user.passwordResetTokenHash).not.toBe(token);
    expect(user.passwordResetExpiresAt.getTime()).toBeGreaterThanOrEqual(
      before + 59 * 60 * 1000,
    );
    expect(user.passwordResetExpiresAt.getTime()).toBeLessThanOrEqual(
      Date.now() + 61 * 60 * 1000,
    );
    expect(user.save).toHaveBeenCalledTimes(1);
  });

  it('answers the same for an unknown email, and sends no mail', async () => {
    const res = await call(
      forgotPassword,
      request({ email: 'nobody@example.com' }),
    );

    expect(res.statusCode).toBe(200);
    expect(res.body.message).toMatch(/password reset/);
    expect(mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('treats a deactivated account like an unknown email', async () => {
    user.isActive = false;
    const res = await call(forgotPassword, request({ email: KNOWN_EMAIL }));

    expect(res.statusCode).toBe(200);
    expect(mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('hands the code back in development only', async () => {
    process.env.NODE_ENV = 'development';
    const res = await call(forgotPassword, request({ email: KNOWN_EMAIL }));

    expect(res.statusCode).toBe(200);
    const [, token] = mailer.sendPasswordResetEmail.mock.calls[0];
    expect(res.body.devResetToken).toBe(token);
  });

  it('rejects a malformed email', async () => {
    const res = await call(forgotPassword, request({ email: 'not-an-email' }));

    expect(res.statusCode).toBe(400);
    expect(mailer.sendPasswordResetEmail).not.toHaveBeenCalled();
  });

  it('rejects non-POST methods', async () => {
    const res = await call(
      forgotPassword,
      request({ email: KNOWN_EMAIL }, { method: 'GET' }),
    );
    expect(res.statusCode).toBe(405);
  });
});

describe('POST /api/auth/reset-password', () => {
  const withPendingCode = (overrides = {}) => {
    user.passwordResetTokenHash = hashResetToken(TOKEN);
    user.passwordResetExpiresAt = new Date(Date.now() + 30 * 60 * 1000);
    Object.assign(user, overrides);
  };

  it('sets the new password and burns the code', async () => {
    withPendingCode();
    const res = await call(
      resetPassword,
      request({ token: TOKEN, newPassword: 'new-password' }),
    );

    expect(res.statusCode).toBe(200);
    expect(user.passwordHash).toBe('new-password');
    expect(user.passwordChangedAt).toBeInstanceOf(Date);
    expect(user.passwordResetTokenHash).toBeUndefined();
    expect(user.passwordResetExpiresAt).toBeUndefined();
    expect(user.save).toHaveBeenCalledTimes(1);

    // The same code cannot be used twice.
    const again = await call(
      resetPassword,
      request({ token: TOKEN, newPassword: 'another-password' }),
    );
    expect(again.statusCode).toBe(400);
    expect(user.passwordHash).toBe('new-password');
  });

  it('rejects an expired code', async () => {
    withPendingCode({
      passwordResetExpiresAt: new Date(Date.now() - 1000),
    });
    const res = await call(
      resetPassword,
      request({ token: TOKEN, newPassword: 'new-password' }),
    );

    expect(res.statusCode).toBe(400);
    expect(user.passwordHash).toBe('hashed-old');
  });

  it('rejects a code that was never issued', async () => {
    const res = await call(
      resetPassword,
      request({ token: TOKEN, newPassword: 'new-password' }),
    );

    expect(res.statusCode).toBe(400);
    expect(user.passwordHash).toBe('hashed-old');
  });

  it('rejects a too-short new password', async () => {
    withPendingCode();
    const res = await call(
      resetPassword,
      request({ token: TOKEN, newPassword: 'abc' }),
    );

    expect(res.statusCode).toBe(400);
    expect(user.passwordHash).toBe('hashed-old');
  });

  it('rejects a malformed code', async () => {
    const res = await call(
      resetPassword,
      request({ token: 'not-a-code', newPassword: 'new-password' }),
    );

    expect(res.statusCode).toBe(400);
  });

  it('rejects non-POST methods', async () => {
    const res = await call(
      resetPassword,
      request(
        { token: 'a'.repeat(64), newPassword: 'new-password' },
        { method: 'GET' },
      ),
    );
    expect(res.statusCode).toBe(405);
  });
});

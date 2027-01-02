/** @fileoverview Status codes and data of the account routes. */
import jwt from 'jsonwebtoken';
import meHandler from '@/pages/api/auth/me';
import loginHandler from '@/pages/api/auth/login';
import dbConnect from '@/lib/mongodb';
import { generateToken } from '@/lib/auth';
import User from '@/models/User';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn(), findOne: jest.fn() },
}));

function response() {
  const res = { statusCode: 200, headers: {} };
  res.status = (code) => ((res.statusCode = code), res);
  res.json = (body) => ((res.body = body), res);
  res.setHeader = (name, value) => (res.headers[name.toLowerCase()] = value);
  return res;
}
const get = (token) => ({
  method: 'GET',
  headers: {},
  cookies: token ? { token } : {},
  socket: {},
});
const signedIn = (user = { _id: 'u1', isActive: true }) =>
  User.findById.mockReturnValue({ select: jest.fn().mockResolvedValue(user) });

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

describe('GET /api/auth/me', () => {
  const status = async (req) => {
    const res = response();
    await meHandler(req, res);
    return res.statusCode;
  };

  it('answers 401 only when the visitor is not signed in', async () => {
    expect(await status(get())).toBe(401);
    expect(await status(get('garbage'))).toBe(401);
    signedIn();
    expect(await status(get(generateToken('u1')))).toBe(200);
  });

  it('answers 503 or 500, not "signed out", when the database fails', async () => {
    dbConnect.mockRejectedValueOnce(new Error('down'));
    expect(await status(get(generateToken('u1')))).toBe(503);
    User.findById.mockReturnValue({
      select: jest.fn().mockRejectedValue(new Error('timeout')),
    });
    expect(await status(get(generateToken('u1')))).toBe(500);
  });
});

it.each([
  [true, 30],
  [false, 7],
])(
  'login with rememberMe %s gives a %i-day token',
  async (rememberMe, days) => {
    User.findOne.mockResolvedValue({
      _id: 'u1',
      createdAt: new Date(),
      comparePassword: jest.fn().mockResolvedValue(true),
      save: jest.fn(),
    });
    const res = response();
    await loginHandler(
      {
        method: 'POST',
        headers: {},
        query: {},
        body: { email: 'a@example.com', password: 'secret', rememberMe },
        socket: { remoteAddress: `203.0.113.${days}` },
      },
      res,
    );
    const decoded = jwt.decode(res.body.token);
    const { iat, exp } = decoded;
    expect((exp - iat) / 86400).toBe(days);
    // Recorded so change-password can keep the 30-day length.
    expect(decoded.rememberMe ?? false).toBe(rememberMe);
  },
);

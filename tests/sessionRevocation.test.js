// #142: changing the password signs out every session issued before it.
import jwt from 'jsonwebtoken';
import { generateToken, isTokenRevoked, verifyToken } from '@/lib/auth';
import { getJwtSecret } from '@/lib/jwtSecret';

jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));

const User = jest.requireMock('@/models/User').default;
const SECRET = getJwtSecret();

const signedAt = (seconds) =>
  jwt.sign({ userId: 'user-1', iat: seconds }, SECRET, { expiresIn: '7d' });

const requestWith = (token) => ({ headers: {}, cookies: { token } });

const storeUser = (passwordChangedAt) => {
  User.findById.mockReturnValue({
    select: jest.fn().mockResolvedValue({
      _id: 'user-1',
      isActive: true,
      passwordChangedAt,
    }),
  });
};

describe('isTokenRevoked', () => {
  const changedAt = new Date('2026-11-28T12:00:00.500Z');
  const changedSec = Math.floor(changedAt.getTime() / 1000);

  it('keeps tokens when the password was never changed', () => {
    expect(isTokenRevoked({ iat: 1 }, { passwordChangedAt: null })).toBe(false);
  });

  it('revokes tokens issued before the change', () => {
    expect(
      isTokenRevoked({ iat: changedSec - 1 }, { passwordChangedAt: changedAt }),
    ).toBe(true);
  });

  it('keeps the token issued in the same second as the change', () => {
    expect(
      isTokenRevoked({ iat: changedSec }, { passwordChangedAt: changedAt }),
    ).toBe(false);
  });

  it('revokes tokens without an issue time once a change happened', () => {
    expect(isTokenRevoked({}, { passwordChangedAt: changedAt })).toBe(true);
  });
});

describe('verifyToken after a password change', () => {
  const now = Math.floor(Date.now() / 1000);

  it('rejects a session started before the change', async () => {
    storeUser(new Date((now - 60) * 1000));
    await expect(
      verifyToken(requestWith(signedAt(now - 3600))),
    ).rejects.toMatchObject({ name: 'AuthError' });
  });

  it('accepts the new session handed out by the change', async () => {
    storeUser(new Date());
    await expect(
      verifyToken(requestWith(generateToken('user-1'))),
    ).resolves.toMatchObject({ _id: 'user-1' });
  });

  it('accepts old sessions for accounts that never changed it', async () => {
    storeUser(null);
    await expect(
      verifyToken(requestWith(signedAt(now - 3600))),
    ).resolves.toMatchObject({ _id: 'user-1' });
  });
});

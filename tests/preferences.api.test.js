import handler from '@/pages/api/users/preferences';
import { AuthError } from '@/lib/authErrors';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  verifyToken: jest.fn().mockResolvedValue({ _id: 'user-1' }),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findByIdAndUpdate: jest.fn() },
}));

const createResponse = () => ({
  status: jest.fn().mockReturnThis(),
  json: jest.fn().mockReturnThis(),
});

const put = (body = { preferences: {} }) => ({
  method: 'PUT',
  body,
  headers: {},
});

describe('PUT /api/users/preferences', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('merges preferences per top-level key and confirms it', async () => {
    const User = jest.requireMock('@/models/User').default;
    const res = createResponse();
    const preferences = { sound: { startupSound: true } };
    await handler(put({ preferences }), res);
    // Per-key $set: keys the client did not send stay untouched (#127).
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith('user-1', {
      $set: { 'preferences.sound': { startupSound: true } },
    });
    expect(res.json).toHaveBeenCalledWith({
      message: 'Preferences updated successfully',
    });
  });

  it('sets every sent key and skips keys that could escape via dots', async () => {
    const User = jest.requireMock('@/models/User').default;
    const res = createResponse();
    // JSON.parse gives __proto__ a real own property; an object literal
    // would just set the prototype and the guard would go untested.
    const preferences = JSON.parse(
      '{"theme":"dark","music":{"trackIds":["orbitos-theme"]},"evil.key":"nope","__proto__":"nope"}',
    );
    await handler(put({ preferences }), res);
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith('user-1', {
      $set: {
        'preferences.theme': 'dark',
        'preferences.music': { trackIds: ['orbitos-theme'] },
      },
    });
  });

  it('returns 400 when every key is unsafe', async () => {
    const User = jest.requireMock('@/models/User').default;
    const res = createResponse();
    await handler(put({ preferences: { 'bad.key': 1 } }), res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('returns 503 when the database is unavailable', async () => {
    const dbConnect = jest.requireMock('@/lib/mongodb').default;
    dbConnect.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    const res = createResponse();
    await handler(put(), res);
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('returns 401 when not signed in', async () => {
    const { verifyToken } = jest.requireMock('@/lib/auth');
    verifyToken.mockRejectedValueOnce(new AuthError('No token provided'));
    const res = createResponse();
    await handler(put(), res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 500, not 401, when saving fails after a healthy connect', async () => {
    const User = jest.requireMock('@/models/User').default;
    User.findByIdAndUpdate.mockRejectedValueOnce(
      new Error('MongoNetworkError'),
    );
    const res = createResponse();
    await handler(put({ preferences: { theme: 'dark' } }), res);
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('returns 500, not 401, when the session lookup hits a DB error', async () => {
    const { verifyToken } = jest.requireMock('@/lib/auth');
    verifyToken.mockRejectedValueOnce(new Error('MongoNetworkError'));
    const res = createResponse();
    await handler(put(), res);
    expect(res.status).toHaveBeenCalledWith(500);
  });

  it('returns 405 for other methods without touching the database', async () => {
    const dbConnect = jest.requireMock('@/lib/mongodb').default;
    const res = createResponse();
    await handler({ method: 'GET', headers: {} }, res);
    expect(res.status).toHaveBeenCalledWith(405);
    expect(dbConnect).not.toHaveBeenCalled();
  });
});

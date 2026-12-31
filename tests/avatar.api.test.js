import avatarHandler, { MAX_AVATAR_BYTES } from '@/pages/api/users/avatar';
import dbConnect from '@/lib/mongodb';
import { verifyToken } from '@/lib/auth';
import { AuthError } from '@/lib/authErrors';
import User from '@/models/User';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({ verifyToken: jest.fn() }));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findByIdAndUpdate: jest.fn() },
}));

const VALID_AVATAR = `data:image/png;base64,${Buffer.from('png').toString('base64')}`;

function createRes() {
  const res = {
    statusCode: 200,
    body: undefined,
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
}

async function call({ method = 'PUT', body = { avatar: VALID_AVATAR } } = {}) {
  const res = createRes();
  await avatarHandler({ method, body, headers: {}, cookies: {} }, res);
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  dbConnect.mockResolvedValue(undefined);
  verifyToken.mockResolvedValue({ _id: 'user-1' });
  User.findByIdAndUpdate.mockResolvedValue({});
});

afterEach(() => {
  console.error.mockRestore();
});

describe('PUT /api/users/avatar', () => {
  it('updates avatar for a valid PNG data URL', async () => {
    const res = await call();
    expect(res.statusCode).toBe(200);
    expect(User.findByIdAndUpdate).toHaveBeenCalledWith('user-1', {
      avatar: VALID_AVATAR,
    });
  });

  it('rejects non-PUT methods with 405', async () => {
    const res = await call({ method: 'GET' });
    expect(res.statusCode).toBe(405);
  });

  it('returns 503 when database is unavailable', async () => {
    dbConnect.mockRejectedValueOnce(new Error('ECONNREFUSED'));
    const res = await call();
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ error: 'Avatar storage is unavailable' });
  });

  it('returns 401 when verifyToken throws an AuthError', async () => {
    verifyToken.mockRejectedValueOnce(new AuthError('No token provided'));
    const res = await call();
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('returns 500 instead of 401 when saving fails with a DB error', async () => {
    User.findByIdAndUpdate.mockRejectedValueOnce(new Error('write timeout'));
    const res = await call();
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Failed to update avatar' });
  });

  it('returns 500 instead of 401 when session lookup hits a DB error', async () => {
    verifyToken.mockRejectedValueOnce(new Error('mongo connection lost'));
    const res = await call();
    expect(res.statusCode).toBe(500);
    expect(res.body).toEqual({ error: 'Failed to verify session' });
  });

  it('rejects oversized base64 avatars with 400', async () => {
    const tooBig = `data:image/png;base64,${Buffer.alloc(MAX_AVATAR_BYTES + 1, 1).toString('base64')}`;
    const res = await call({ body: { avatar: tooBig } });
    expect(res.statusCode).toBe(400);
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });

  it('rejects SVG data URLs with 400', async () => {
    const svg = `data:image/svg+xml;base64,${Buffer.from('<svg/>').toString('base64')}`;
    const res = await call({ body: { avatar: svg } });
    expect(res.statusCode).toBe(400);
    expect(User.findByIdAndUpdate).not.toHaveBeenCalled();
  });
});

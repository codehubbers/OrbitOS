import { canAccess } from '@/pages/api/socket/io';
import usersHandler from '@/pages/api/users/index';
import gdriveHandler from '@/pages/api/files/gdrive';
import callbackHandler from '@/pages/api/auth/google/callback';
import { getDriveClient } from '@/lib/googleDrive';
import User from '@/models/User';
import { loadFromDelay, formatBytes } from '@/pages/apps/monitor';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({
  verifyToken: jest.fn().mockResolvedValue({ _id: 'me' }),
}));
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { find: jest.fn() },
}));
jest.mock('@/models/Document', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));
jest.mock('@/lib/googleDrive', () => ({
  ...jest.requireActual('@/lib/googleDrive'),
  getDriveClient: jest.fn(),
  createOAuthClient: jest.fn(() => ({
    getToken: jest.fn().mockResolvedValue({ tokens: { access_token: 'abc' } }),
  })),
}));

function mockRes() {
  const res = {
    headers: {},
    status: jest.fn(() => res),
    json: jest.fn(() => res),
    end: jest.fn(() => res),
    redirect: jest.fn(() => res),
    setHeader: jest.fn((k, v) => {
      res.headers[k.toLowerCase()] = v;
    }),
  };
  return res;
}

describe('shared document access', () => {
  const doc = {
    owner: 'owner',
    collaborators: [
      { user: 'viewer', permission: 'view' },
      { user: 'editor', permission: 'edit' },
    ],
  };

  it('lets the owner and collaborators in', () => {
    expect(canAccess(doc, 'owner', true)).toBe(true);
    expect(canAccess(doc, 'viewer')).toBe(true);
    expect(canAccess(doc, 'editor', true)).toBe(true);
  });

  it('keeps strangers out and viewers read-only', () => {
    expect(canAccess(doc, 'stranger')).toBe(false);
    expect(canAccess(doc, 'viewer', true)).toBe(false);
    expect(canAccess(null, 'owner')).toBe(false);
  });
});

describe('GET /api/users', () => {
  it('only asks for public profile fields', async () => {
    const lean = jest.fn().mockResolvedValue([]);
    const limit = jest.fn(() => ({ lean }));
    const select = jest.fn(() => ({ limit }));
    User.find.mockReturnValue({ select });

    const res = mockRes();
    await usersHandler({ method: 'GET', headers: {} }, res);

    expect(select).toHaveBeenCalledWith('username displayName avatar');
    expect(res.json).toHaveBeenCalledWith([]);
  });
});

describe('/api/files/gdrive', () => {
  it('says so when Drive is not connected', async () => {
    getDriveClient.mockReturnValue(null);
    const res = mockRes();
    await gdriveHandler({ method: 'GET', headers: {}, query: {} }, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('lists files from the app folder', async () => {
    const list = jest.fn().mockResolvedValue({
      data: {
        files: [
          {
            id: 'abc123def456',
            name: 'notes.txt',
            mimeType: 'text/plain',
            modifiedTime: '2026-01-01T00:00:00Z',
            size: '12',
          },
        ],
      },
    });
    getDriveClient.mockReturnValue({ files: { list } });

    const res = mockRes();
    await gdriveHandler({ method: 'GET', headers: {}, query: {} }, res);

    expect(list.mock.calls[0][0].spaces).toBe('appDataFolder');
    expect(res.json).toHaveBeenCalledWith([
      {
        id: 'abc123def456',
        name: 'notes.txt',
        mimeType: 'text/plain',
        size: 12,
        lastModified: '2026-01-01T00:00:00Z',
      },
    ]);
  });

  it('rejects odd file ids', async () => {
    getDriveClient.mockReturnValue({ files: {} });
    const res = mockRes();
    await gdriveHandler(
      { method: 'GET', headers: {}, query: { id: { $ne: null } } },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('Google sign-in callback', () => {
  it('refuses a callback without the matching state cookie', async () => {
    const res = mockRes();
    await callbackHandler(
      {
        headers: { cookie: 'gdrive_state=aaa' },
        query: { code: 'x', state: 'bbb' },
      },
      res,
    );
    expect(res.redirect).toHaveBeenCalledWith('/?error=google_auth_failed');
  });

  it('stores the Drive token when state matches', async () => {
    const res = mockRes();
    await callbackHandler(
      {
        headers: { cookie: 'gdrive_state=aaa' },
        query: { code: 'x', state: 'aaa' },
      },
      res,
    );
    expect(res.redirect).toHaveBeenCalledWith('/');
    expect(res.headers['set-cookie'].join(';')).toContain('gdrive_token=abc');
  });
});

describe('system monitor helpers', () => {
  it('turns timer delay into a load figure', () => {
    expect(loadFromDelay(1000, 1000)).toBe(0);
    expect(loadFromDelay(1000, 1300)).toBeCloseTo(30);
    expect(loadFromDelay(1000, 5000)).toBe(100);
  });

  it('formats byte counts', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(undefined)).toBe('—');
  });
});

/**
 * @jest-environment node
 */

jest.mock('@/lib/mongodb', () => jest.fn().mockResolvedValue(undefined));

const mockVerifyToken = jest.fn();
jest.mock('@/lib/auth', () => ({
  verifyToken: (...args) => mockVerifyToken(...args),
  hasLocalAdminSession: jest.fn(() => false),
}));

const mockFindByIdAndUpdate = jest.fn();
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: {
    findByIdAndUpdate: (...args) => mockFindByIdAndUpdate(...args),
  },
}));

import meHandler from '../src/pages/api/auth/me';
import preferencesHandler from '../src/pages/api/users/preferences';

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    setHeader: jest.fn(),
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

describe('Wallpaper migration in auth/preferences API routes', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('GET /api/auth/me migrates legacy .jpg wallpaper preference to .webp', async () => {
    mockVerifyToken.mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
      username: 'alice',
      email: 'alice@example.com',
      displayName: 'Alice',
      avatar: '',
      roles: ['user'],
      permissions: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      preferences: {
        wallpaper: '/backgrounds/orbitos-default.jpg',
        theme: 'dark',
      },
      installedApps: [],
    });

    const req = { method: 'GET', headers: {}, cookies: {} };
    const res = createMockRes();

    await meHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.user.preferences.wallpaper).toBe(
      '/backgrounds/orbit-default.webp',
    );
  });

  it('PUT /api/users/preferences normalizes legacy .jpg wallpaper before $set', async () => {
    mockVerifyToken.mockResolvedValue({
      _id: '507f1f77bcf86cd799439011',
    });
    mockFindByIdAndUpdate.mockResolvedValue({
      preferences: { wallpaper: '/backgrounds/orbit-default.webp' },
    });

    const req = {
      method: 'PUT',
      headers: {},
      cookies: {},
      body: {
        preferences: {
          wallpaper: '/backgrounds/orbit-default.jpg',
        },
      },
    };
    const res = createMockRes();

    await preferencesHandler(req, res);

    expect(res.statusCode).toBe(200);
    expect(mockFindByIdAndUpdate).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      {
        $set: { 'preferences.wallpaper': '/backgrounds/orbit-default.webp' },
      },
    );
  });
});

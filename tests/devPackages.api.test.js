import fs from 'fs';
import os from 'os';
import path from 'path';
import devPackagesHandler from '@/pages/api/packages/dev';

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

describe('GET /api/packages/dev', () => {
  const originalEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
  });

  it('rejects non-GET methods with 405', async () => {
    const res = createRes();
    await devPackagesHandler({ method: 'POST', query: {} }, res);
    expect(res.statusCode).toBe(405);
  });

  it('returns 403 outside development mode', async () => {
    process.env.NODE_ENV = 'production';
    const res = createRes();
    await devPackagesHandler({ method: 'GET', query: { path: 'demo' } }, res);
    expect(res.statusCode).toBe(403);
  });

  it.each([
    ['path traversal with ..', '../../etc'],
    ['absolute path outside workspace', '/etc'],
    ['null byte in path', 'demo\0/../../etc'],
  ])('rejects %s with 400 in development mode', async (_name, folderPath) => {
    process.env.NODE_ENV = 'development';
    const res = createRes();
    await devPackagesHandler(
      { method: 'GET', query: { path: folderPath } },
      res,
    );
    expect(res.statusCode).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid folder path' });
  });

  it('rejects a symlink inside the workspace that points outside it', async () => {
    process.env.NODE_ENV = 'development';
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitos-ext-'));
    const linkName = `.tmp-symlink-test-${Date.now()}`;
    const linkPath = path.join(process.cwd(), linkName);
    fs.symlinkSync(outsideDir, linkPath);
    try {
      const res = createRes();
      await devPackagesHandler(
        { method: 'GET', query: { path: linkName } },
        res,
      );
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid folder path' });
    } finally {
      fs.unlinkSync(linkPath);
      fs.rmSync(outsideDir, { recursive: true, force: true });
    }
  });
});

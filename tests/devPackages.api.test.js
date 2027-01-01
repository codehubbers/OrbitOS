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
  const originalRoot = process.env.ORBIT_DEV_PACKAGES_ROOT;

  afterEach(() => {
    process.env.NODE_ENV = originalEnv;
    if (originalRoot === undefined) {
      delete process.env.ORBIT_DEV_PACKAGES_ROOT;
    } else {
      process.env.ORBIT_DEV_PACKAGES_ROOT = originalRoot;
    }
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

  it('loads a valid package inside ORBIT_DEV_PACKAGES_ROOT', async () => {
    process.env.NODE_ENV = 'development';
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitos-dev-root-'));
    const pkgDir = path.join(rootDir, 'demo-app');
    fs.mkdirSync(pkgDir);
    fs.writeFileSync(
      path.join(pkgDir, 'orbit.json'),
      JSON.stringify({ id: 'demo-app', name: 'Demo', version: '1.0.0' }),
    );
    fs.writeFileSync(path.join(pkgDir, 'App.jsx'), 'const App = () => null;');
    process.env.ORBIT_DEV_PACKAGES_ROOT = rootDir;

    try {
      const res = createRes();
      await devPackagesHandler(
        { method: 'GET', query: { path: 'demo-app' } },
        res,
      );
      expect(res.statusCode).toBe(200);
      expect(res.body.manifest.id).toBe('demo-app');
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
    }
  });

  it('rejects a symlink inside the allowed root that points outside it', async () => {
    process.env.NODE_ENV = 'development';
    const rootDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitos-dev-root-'));
    const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'orbitos-ext-'));
    const linkPath = path.join(rootDir, 'escape-link');
    process.env.ORBIT_DEV_PACKAGES_ROOT = rootDir;

    try {
      try {
        fs.symlinkSync(
          outsideDir,
          linkPath,
          process.platform === 'win32' ? 'junction' : 'dir',
        );
      } catch (err) {
        if (err && err.code === 'EPERM' && process.platform === 'win32') {
          return;
        }
        throw err;
      }
      const res = createRes();
      await devPackagesHandler(
        { method: 'GET', query: { path: 'escape-link' } },
        res,
      );
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({ error: 'Invalid folder path' });
    } finally {
      fs.rmSync(rootDir, { recursive: true, force: true });
      fs.rmSync(outsideDir, { recursive: true, force: true });
    }
  });
});

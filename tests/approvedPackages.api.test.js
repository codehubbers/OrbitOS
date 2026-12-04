import handler from '@/pages/api/packages/approved';

function createResponse() {
  return {
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
  };
}

const lockFile = (lock) => ({
  content: Buffer.from(JSON.stringify(lock)).toString('base64'),
});

// A package that only has the fields orbit.schema.json requires.
const minimalLock = {
  signature: 'orbit-signed',
  downloadUrl: 'https://example.com/app.zip',
  manifest: {
    id: 'orbit-terminal',
    name: 'Terminal',
    version: '1.0.0',
    entry: 'App.jsx',
  },
};

function mockGitHub() {
  global.fetch = jest.fn((url) => {
    const body = url.endsWith('/contents')
      ? [{ name: 'example-app', type: 'dir' }]
      : lockFile(minimalLock);
    return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
  });
}

describe('/api/packages/approved', () => {
  const env = process.env;

  beforeEach(() => {
    process.env = { ...env };
    delete process.env.GITHUB_TOKEN;
    delete process.env.ORBIT_PACKAGES_REPO;
    jest.spyOn(console, 'log').mockImplementation(() => {});
    mockGitHub();
  });

  afterEach(() => {
    process.env = env;
    jest.restoreAllMocks();
  });

  it('reads the public repo without an Authorization header when GITHUB_TOKEN is unset', async () => {
    const res = createResponse();
    await handler({ method: 'GET' }, res);

    expect(res.status).toHaveBeenCalledWith(200);
    for (const [url, options] of global.fetch.mock.calls) {
      expect(url).toContain('/repos/codehubbers/OrbitOSPackages/');
      expect(options.headers).not.toHaveProperty('Authorization');
    }
  });

  it('sends the token when GITHUB_TOKEN is set', async () => {
    process.env.GITHUB_TOKEN = 'secret';
    process.env.ORBIT_PACKAGES_REPO = 'someone/packages';
    const res = createResponse();
    await handler({ method: 'GET' }, res);

    for (const [url, options] of global.fetch.mock.calls) {
      expect(url).toContain('/repos/someone/packages/');
      expect(options.headers.Authorization).toBe('token secret');
    }
  });

  it('keeps manifest.id instead of the folder name', async () => {
    const res = createResponse();
    await handler({ method: 'GET' }, res);

    const [packages] = res.json.mock.calls[0];
    expect(packages).toHaveLength(1);
    expect(packages[0].id).toBe('orbit-terminal');
  });
});

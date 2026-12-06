// #193: never sign sessions with a missing or publicly known JWT secret
// outside local development.
const loadGetJwtSecret = () => {
  let getJwtSecret;
  jest.isolateModules(() => {
    ({ getJwtSecret } = require('@/lib/jwtSecret'));
  });
  return getJwtSecret;
};

describe('getJwtSecret', () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  const setEnv = (nodeEnv, secret) => {
    process.env.NODE_ENV = nodeEnv;
    if (secret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = secret;
  };

  it('returns the configured secret in production', () => {
    setEnv('production', 'a-long-random-value');
    expect(loadGetJwtSecret()()).toBe('a-long-random-value');
  });

  it.each([
    ['unset', undefined, /not set/],
    ['empty', '', /not set/],
    ['blank', '   ', /not set/],
    ['the old built-in default', 'orbitos-secret-key', /publicly known/],
    [
      'the .env.example placeholder',
      'your-secure-jwt-secret-key',
      /publicly known/,
    ],
  ])('throws in production when the secret is %s', (_, secret, message) => {
    setEnv('production', secret);
    expect(() => loadGetJwtSecret()()).toThrow(message);
  });

  it('is not an auth error, so routes answer 500 instead of 401', () => {
    setEnv('production', undefined);
    const { isAuthError } = require('@/lib/authErrors');
    let thrown;
    try {
      loadGetJwtSecret()();
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(Error);
    expect(isAuthError(thrown)).toBe(false);
  });

  it('falls back with a single warning in development', () => {
    setEnv('development', undefined);
    const getJwtSecret = loadGetJwtSecret();
    expect(getJwtSecret()).toBe('orbitos-secret-key');
    expect(getJwtSecret()).toBe('orbitos-secret-key');
    expect(console.warn).toHaveBeenCalledTimes(1);
  });

  it('falls back silently in tests', () => {
    setEnv('test', undefined);
    expect(loadGetJwtSecret()()).toBe('orbitos-secret-key');
    expect(console.warn).not.toHaveBeenCalled();
  });

  it('refuses to sign a session token in production without a secret', () => {
    setEnv('production', undefined);
    let generateToken;
    jest.isolateModules(() => {
      jest.doMock('@/models/User', () => ({ __esModule: true, default: {} }));
      ({ generateToken } = require('@/lib/auth'));
    });
    expect(() => generateToken('user-1')).toThrow(/not set/);
  });
});

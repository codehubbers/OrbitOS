import {
  getAllowedSocketOrigins,
  isAllowedSocketOrigin,
} from '@/lib/socketOrigins';

describe('Socket.IO origin allowlist', () => {
  const originalEnv = {
    NODE_ENV: process.env.NODE_ENV,
    ORBITOS_PUBLIC_URL: process.env.ORBITOS_PUBLIC_URL,
    ORBITOS_DEV_PORT: process.env.ORBITOS_DEV_PORT,
  };

  afterEach(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('allows only the configured production origin', () => {
    process.env.NODE_ENV = 'production';
    process.env.ORBITOS_PUBLIC_URL = 'https://orbitos.example.com/path';
    const allowed = getAllowedSocketOrigins();

    expect(isAllowedSocketOrigin('https://orbitos.example.com', allowed)).toBe(
      true,
    );
    expect(isAllowedSocketOrigin('https://attacker.example', allowed)).toBe(
      false,
    );
  });

  it('allows localhost ports in development and requests without an Origin', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.ORBITOS_PUBLIC_URL;
    const allowed = getAllowedSocketOrigins();

    expect(isAllowedSocketOrigin('http://localhost:3000', allowed)).toBe(true);
    expect(isAllowedSocketOrigin(null, allowed)).toBe(true);
    expect(isAllowedSocketOrigin('https://attacker.example', allowed)).toBe(
      false,
    );
  });
});

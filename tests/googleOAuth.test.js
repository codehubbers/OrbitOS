import { OAuth2Client } from 'google-auth-library';
import {
  createGoogleOAuthClient,
  getGoogleRedirectUri,
  GoogleOAuthConfigError,
} from '@/lib/googleOAuth';

jest.mock('google-auth-library', () => ({ OAuth2Client: jest.fn() }));

describe('Google OAuth configuration', () => {
  const originalEnv = {
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
    GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
    GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
    NODE_ENV: process.env.NODE_ENV,
  };

  beforeEach(() => {
    delete process.env.GOOGLE_CLIENT_ID;
    delete process.env.GOOGLE_CLIENT_SECRET;
    delete process.env.GOOGLE_REDIRECT_URI;
    OAuth2Client.mockClear();
  });

  afterAll(() => {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('uses localhost for development when no redirect URI is supplied', () => {
    process.env.NODE_ENV = 'development';
    expect(getGoogleRedirectUri()).toBe(
      'http://localhost:3000/api/auth/google/callback',
    );
  });

  it('requires an explicit redirect URI in production', () => {
    process.env.NODE_ENV = 'production';
    expect(() => getGoogleRedirectUri()).toThrow(GoogleOAuthConfigError);
  });

  it('requires both Google OAuth credentials', () => {
    process.env.NODE_ENV = 'development';
    expect(() => createGoogleOAuthClient()).toThrow(GoogleOAuthConfigError);
  });

  it('requires HTTPS and the callback path in production', () => {
    process.env.NODE_ENV = 'production';
    process.env.GOOGLE_REDIRECT_URI =
      'http://orbitos.example.com/api/auth/google/callback';
    expect(() => getGoogleRedirectUri()).toThrow(GoogleOAuthConfigError);
  });

  it('creates the client with the configured callback URI', () => {
    process.env.NODE_ENV = 'production';
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    process.env.GOOGLE_REDIRECT_URI =
      'https://orbitos.example.com/api/auth/google/callback';

    createGoogleOAuthClient();

    expect(OAuth2Client).toHaveBeenCalledWith(
      'client-id',
      'client-secret',
      'https://orbitos.example.com/api/auth/google/callback',
    );
  });
});

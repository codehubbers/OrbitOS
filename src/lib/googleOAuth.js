import { OAuth2Client } from 'google-auth-library';

const CALLBACK_PATH = '/api/auth/google/callback';

export class GoogleOAuthConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GoogleOAuthConfigError';
  }
}

export function getGoogleRedirectUri() {
  const configuredUri = process.env.GOOGLE_REDIRECT_URI?.trim();
  const redirectUri =
    configuredUri ||
    (process.env.NODE_ENV !== 'production'
      ? `http://localhost:3000${CALLBACK_PATH}`
      : null);

  if (!redirectUri) {
    throw new GoogleOAuthConfigError(
      'Google sign-in is not configured on this server.',
    );
  }

  let parsed;
  try {
    parsed = new URL(redirectUri);
  } catch (error) {
    throw new GoogleOAuthConfigError(
      'GOOGLE_REDIRECT_URI must be a valid absolute URL.',
    );
  }

  if (
    !['http:', 'https:'].includes(parsed.protocol) ||
    parsed.pathname !== CALLBACK_PATH ||
    parsed.search ||
    parsed.hash ||
    parsed.username ||
    parsed.password ||
    (process.env.NODE_ENV === 'production' && parsed.protocol !== 'https:')
  ) {
    throw new GoogleOAuthConfigError(
      `GOOGLE_REDIRECT_URI must be an HTTPS URL ending in ${CALLBACK_PATH} in production.`,
    );
  }

  return parsed.toString();
}

export function createGoogleOAuthClient() {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    throw new GoogleOAuthConfigError(
      'Google sign-in is not configured on this server.',
    );
  }

  return new OAuth2Client(clientId, clientSecret, getGoogleRedirectUri());
}

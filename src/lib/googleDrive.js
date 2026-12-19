import { OAuth2Client } from 'google-auth-library';
import { drive as createDriveClient } from '@googleapis/drive';
import * as cookie from 'cookie';

export const DRIVE_TOKEN_COOKIE = 'gdrive_token';
export const OAUTH_STATE_COOKIE = 'gdrive_state';

export function isDriveConfigured() {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET,
  );
}

export function getCallbackUrl(req) {
  const protocol =
    req.headers['x-forwarded-proto'] ||
    (req.socket?.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return `${protocol}://${host}/api/auth/google/callback`;
}

export function createOAuthClient(req) {
  return new OAuth2Client(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    getCallbackUrl(req),
  );
}

export function readCookie(req, name) {
  return cookie.parse(req.headers.cookie || '')[name];
}

export function sessionCookie(name, value, maxAge) {
  return cookie.serialize(name, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'development',
    sameSite: 'lax',
    path: '/',
    maxAge,
  });
}

// Returns a Drive client for the signed-in Google account, or null.
export function getDriveClient(req) {
  const accessToken = readCookie(req, DRIVE_TOKEN_COOKIE);
  if (!accessToken) return null;

  const auth = createOAuthClient(req);
  auth.setCredentials({ access_token: accessToken });
  return createDriveClient({ version: 'v3', auth });
}

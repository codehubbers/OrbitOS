// Password-reset codes (forgot password): the raw code goes to the user
// by email, only its SHA-256 hash is stored on the User document, so a
// leaked database dump cannot be used to reset passwords.

import crypto from 'crypto';

export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export const generateResetToken = () => crypto.randomBytes(32).toString('hex');

export const hashResetToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

/**
 * The link emailed to the user. ORBITOS_APP_URL wins when set (correct
 * behind proxies); otherwise the request's own host is used, which is
 * what a self-hosted instance served directly would want.
 */
export const resetUrlFor = (req, token) => {
  const configured = process.env.ORBITOS_APP_URL?.replace(/\/$/, '');
  if (configured) return `${configured}/auth?resetToken=${token}`;
  const proto = req.headers['x-forwarded-proto']?.split(',')[0] || 'http';
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  return host ? `${proto}://${host}/auth?resetToken=${token}` : null;
};

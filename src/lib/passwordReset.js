// Password-reset codes (forgot password): the raw code goes to the user
// by email, only its SHA-256 hash is stored on the User document, so a
// leaked database dump cannot be used to reset passwords.

import crypto from 'crypto';

export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // 1 hour

export const generateResetToken = () => crypto.randomBytes(32).toString('hex');

export const hashResetToken = (token) =>
  crypto.createHash('sha256').update(token).digest('hex');

/**
 * The link emailed to the user, built only from ORBITOS_APP_URL.
 *
 * Never derive it from the request: X-Forwarded-Host/Host are
 * client-controlled, so a forged request could email the victim a
 * link to an attacker's site carrying the real reset code. When
 * ORBITOS_APP_URL is unset there is no link and the email carries
 * just the code, which the user types into the app themselves.
 */
export const resetUrlFor = (token) => {
  const configured = process.env.ORBITOS_APP_URL?.trim().replace(/\/+$/, '');
  return configured ? `${configured}/auth?resetToken=${token}` : null;
};

import crypto from 'crypto';
import {
  DRIVE_TOKEN_COOKIE,
  OAUTH_STATE_COOKIE,
  createOAuthClient,
  readCookie,
  sessionCookie,
} from '../../../../lib/googleDrive';

function sameState(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

export default async function handler(req, res) {
  const { code, state } = req.query;
  const expected = readCookie(req, OAUTH_STATE_COOKIE);
  const clearState = sessionCookie(OAUTH_STATE_COOKIE, '', 0);

  if (typeof code !== 'string' || !sameState(state, expected)) {
    res.setHeader('Set-Cookie', clearState);
    return res.redirect('/?error=google_auth_failed');
  }

  try {
    const { tokens } = await createOAuthClient(req).getToken(code);
    res.setHeader('Set-Cookie', [
      clearState,
      sessionCookie(DRIVE_TOKEN_COOKIE, tokens.access_token, 3600),
    ]);
    res.redirect('/');
  } catch (error) {
    console.error('Google sign-in failed:', error.message);
    res.setHeader('Set-Cookie', clearState);
    res.redirect('/?error=google_auth_failed');
  }
}

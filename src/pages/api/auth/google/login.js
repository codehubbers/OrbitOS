import crypto from 'crypto';
import {
  OAUTH_STATE_COOKIE,
  createOAuthClient,
  isDriveConfigured,
  sessionCookie,
} from '../../../../lib/googleDrive';

export default function handler(req, res) {
  if (!isDriveConfigured()) {
    return res.redirect('/?error=google_not_configured');
  }

  // Random value we check again in the callback, so nobody can finish
  // a sign-in that this browser didn't start.
  const state = crypto.randomBytes(24).toString('hex');
  res.setHeader('Set-Cookie', sessionCookie(OAUTH_STATE_COOKIE, state, 600));

  const url = createOAuthClient(req).generateAuthUrl({
    access_type: 'offline',
    scope: [
      'https://www.googleapis.com/auth/drive.appdata',
      'https://www.googleapis.com/auth/userinfo.email',
    ],
    state,
  });

  res.redirect(url);
}

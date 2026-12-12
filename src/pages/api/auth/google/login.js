// src/pages/api/auth/google/login.js

import {
  createGoogleOAuthClient,
  GoogleOAuthConfigError,
} from '../../../../lib/googleOAuth';

export default function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const oauth2Client = createGoogleOAuthClient();
    const url = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: [
        'https://www.googleapis.com/auth/drive.appdata',
        'https://www.googleapis.com/auth/userinfo.email',
      ],
    });

    return res.redirect(url);
  } catch (error) {
    if (error instanceof GoogleOAuthConfigError) {
      return res.redirect('/google-auth-error?reason=not-configured');
    }
    return res.status(500).json({ error: 'Could not start Google sign-in.' });
  }
}

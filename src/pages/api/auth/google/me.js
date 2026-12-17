// src/pages/api/auth/google/me.js

import * as cookie from 'cookie';
import { createGoogleOAuthClient } from '../../../../lib/googleOAuth';

export default async function handler(req, res) {
  try {
    const oauth2Client = createGoogleOAuthClient();

    const cookies = cookie.parse(req.headers.cookie || '');
    const accessToken = cookies.gdrive_token;

    if (!accessToken) {
      return res.status(401).json({ error: 'Not authenticated with Google' });
    }

    oauth2Client.setCredentials({ access_token: accessToken });

    // The userinfo endpoint is a plain GET with a Bearer token; calling it
    // directly avoids pulling the full googleapis client into the image.
    const userInfoRes = await fetch(
      'https://www.googleapis.com/oauth2/v2/userinfo',
      { headers: { Authorization: `Bearer ${accessToken}` } },
    );
    if (!userInfoRes.ok) {
      throw new Error(`userinfo responded ${userInfoRes.status}`);
    }
    const userInfo = await userInfoRes.json();

    res.status(200).json({ email: userInfo.email });
  } catch (error) {
    res.status(500).json({ error: 'Failed to get user info from Google' });
  }
}

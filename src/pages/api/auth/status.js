// src/pages/api/auth/status.js
import { drive as createDriveClient } from '@googleapis/drive';
import * as cookie from 'cookie';
import { createGoogleOAuthClient } from '../../../lib/googleOAuth';

export default async function handler(req, res) {
  try {
    const cookies = cookie.parse(req.headers.cookie || '');
    const accessToken = cookies.gdrive_token;

    if (!accessToken) {
      return res.status(200).json({ connected: false });
    }

    const oauth2Client = createGoogleOAuthClient();

    oauth2Client.setCredentials({ access_token: accessToken });
    const drive = createDriveClient({ version: 'v3', auth: oauth2Client });

    // Test app data folder access
    await drive.files.list({
      q: "name='test'",
      spaces: 'appDataFolder',
      pageSize: 1,
    });

    res.status(200).json({ connected: true, hasAppDataAccess: true });
  } catch (error) {
    res.status(200).json({ connected: false, hasAppDataAccess: false });
  }
}

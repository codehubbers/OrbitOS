import * as cookie from 'cookie';
import { createGoogleOAuthClient } from '../../../../lib/googleOAuth';

export default async function handler(req, res) {
  const { code } = req.query;
  try {
    const oauth2Client = createGoogleOAuthClient();
    const { tokens } = await oauth2Client.getToken(code);
    res.setHeader(
      'Set-Cookie',
      cookie.serialize('gdrive_token', tokens.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV !== 'development',
        maxAge: 3600, // 1 hour
        sameSite: 'lax',
        path: '/',
      }),
    );
    return res.redirect('/');
  } catch (error) {
    console.error('Error authenticating with Google:', error);
    return res.redirect('/google-auth-error?reason=failed');
  }
}

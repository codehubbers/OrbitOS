import dbConnect from '../../../lib/mongodb';
import { hasLocalAdminSession, verifyToken } from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import { migrateWallpaperPath } from '../../../lib/wallpapers';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    if (!hasLocalAdminSession(req)) {
      await dbConnect();
    }
  } catch (error) {
    console.error('Session API: database unavailable:', error.message);
    return res.status(503).json({ error: 'Session storage is unavailable' });
  }

  try {
    const user = await verifyToken(req);

    // Prevent caching to ensure fresh user data
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const preferences = user.preferences
      ? {
          ...(typeof user.preferences.toObject === 'function'
            ? user.preferences.toObject()
            : user.preferences),
          ...(user.preferences.wallpaper
            ? { wallpaper: migrateWallpaperPath(user.preferences.wallpaper) }
            : {}),
        }
      : user.preferences;

    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        displayName: user.displayName,
        avatar: user.avatar,
        roles: user.roles,
        permissions: user.permissions,
        createdAt: user.createdAt,
        preferences,
        installedApps: user.installedApps || [],
      },
    });
  } catch (error) {
    // Only a missing or invalid session is a 401: the client remembers that
    // answer as "signed out", which a database hiccup must not cause.
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    console.error('Session API: could not verify session:', error.message);
    res.status(500).json({ error: 'Failed to verify session' });
  }
}

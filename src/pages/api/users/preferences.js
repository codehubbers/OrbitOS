import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import User from '../../../models/User';
import { body } from 'express-validator';
import { withValidation } from '../../../middleware/withValidation';
import { sanitizeLayout } from '../../../lib/desktopLayout';
import { migrateWallpaperPath } from '../../../lib/wallpapers';

const rules = [
  body('preferences')
    .custom(
      (value) =>
        value !== null && typeof value === 'object' && !Array.isArray(value),
    )
    .withMessage('preferences must be an object'),
];

async function handler(req, res) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Preferences API: database unavailable:', error.message);
    return res
      .status(503)
      .json({ error: 'Preferences storage is unavailable' });
  }

  let user;
  try {
    user = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    console.error('Preferences API: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  const { preferences } = req.body || {};
  if (!preferences) {
    return res.status(400).json({ error: 'Preferences data is required' });
  }

  // Merge per top-level key instead of replacing the whole preferences
  // document. Every client (music player, weather, wallpaper...) builds its
  // PUT body from a snapshot that may predate another feature's save, so a
  // full replace quietly wipes keys the writer never touched (#127). Key
  // names are restricted so a crafted key cannot escape the preferences
  // subdocument via dotted paths.
  const SAFE_KEY = /^[A-Za-z0-9_-]+$/;
  const setOps = {};
  for (const [key, value] of Object.entries(preferences)) {
    if (!SAFE_KEY.test(key) || key === '__proto__') continue;
    if (key === 'desktopIcons') {
      // Free-form in the schema, so clean it here: safe app ids, integer
      // cells in range, never two icons in one cell (#93).
      const layout = sanitizeLayout(value);
      if (!layout) {
        return res
          .status(400)
          .json({ error: 'desktopIcons must be an object' });
      }
      setOps['preferences.desktopIcons'] = layout;
      continue;
    }
    if (key === 'wallpaper') {
      setOps['preferences.wallpaper'] = migrateWallpaperPath(value);
      continue;
    }
    setOps[`preferences.${key}`] = value;
  }
  if (Object.keys(setOps).length === 0) {
    return res.status(400).json({ error: 'Preferences data is required' });
  }

  try {
    await User.findByIdAndUpdate(user._id, { $set: setOps });
    return res.json({ message: 'Preferences updated successfully' });
  } catch (error) {
    // A database hiccup isn't an auth problem: don't tell the client to sign in.
    console.error('Preferences API: save failed:', error.message);
    return res.status(500).json({ error: 'Failed to save preferences' });
  }
}

const validated = withValidation(rules)(handler);
export default function preferencesRoute(req, res) {
  return req.method === 'PUT' ? validated(req, res) : handler(req, res);
}

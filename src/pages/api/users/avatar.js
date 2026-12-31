import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import User from '../../../models/User';
import { body } from 'express-validator';
import { withValidation } from '../../../middleware/withValidation';

// Avatars are stored as image data URLs. Reject anything else (for example
// a javascript: URL or an SVG, which can carry scripts).
const AVATAR = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i;
export const MAX_AVATAR_BYTES = 512 * 1024; // 512 KB decoded

export function decodedBase64Size(dataUrl) {
  const commaIndex = dataUrl.indexOf(',');
  if (commaIndex === -1) return 0;
  const base64 = dataUrl.slice(commaIndex + 1);
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.floor((base64.length * 3) / 4) - padding;
}

const rules = [
  body('avatar')
    .isString()
    .withMessage('Avatar must be text')
    .bail()
    .matches(AVATAR)
    .withMessage('Avatar must be a PNG, JPEG, GIF or WebP image')
    .bail()
    .custom((value) => decodedBase64Size(value) <= MAX_AVATAR_BYTES)
    .withMessage('Avatar must be 512 KB or smaller'),
];

async function handler(req, res) {
  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Avatar API: database unavailable:', error.message);
    return res.status(503).json({ error: 'Avatar storage is unavailable' });
  }

  let user;
  try {
    user = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    console.error('Avatar API: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  const { avatar } = req.body;
  if (!avatar) {
    return res.status(400).json({ error: 'Avatar data is required' });
  }

  try {
    // Update user avatar
    await User.findByIdAndUpdate(user._id, { avatar });
    return res.json({ message: 'Avatar updated successfully' });
  } catch (error) {
    console.error('Avatar API: save failed:', error.message);
    return res.status(500).json({ error: 'Failed to update avatar' });
  }
}

const validated = withValidation(rules)(handler);
export default function avatarRoute(req, res) {
  return req.method === 'PUT' ? validated(req, res) : handler(req, res);
}

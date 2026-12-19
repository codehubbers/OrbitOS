import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import User from '../../../models/User';

// Public profile fields only. Emails, preferences (which include the saved
// weather location) and installed apps stay private.
const PUBLIC_FIELDS = 'username displayName avatar';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  await dbConnect();
  try {
    await verifyToken(req);
  } catch {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const users = await User.find({ isActive: true })
    .select(PUBLIC_FIELDS)
    .limit(200)
    .lean();
  res.json(users);
}

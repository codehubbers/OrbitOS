// POST /api/auth/verify-password (#98)
//
// Unlocks the lock screen. The password is always checked here on the
// server with User#comparePassword (bcrypt); the client never compares
// anything itself.
//
// Wrong passwords are rate limited (see the bottom of this file), so the
// lock screen can't be brute forced: after too many tries the endpoint
// answers 429 and LockScreen shows "Too many attempts".

import jwt from 'jsonwebtoken';
import dbConnect from '../../../lib/mongodb';
import { clientKey, withRateLimit } from '../../../middleware/withRateLimit';
import { hasLocalAdminSession, verifyToken } from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import User from '../../../models/User';

// Same numbers as login (#136): 5 wrong passwords per session per IP in
// 15 minutes, and 20 per IP across all sessions.
export const UNLOCK_LIMIT = { windowMs: 15 * 60 * 1000, max: 5 };
export const UNLOCK_IP_LIMIT = { windowMs: 15 * 60 * 1000, max: 20 };

// Which account the request is for, read from the session token without
// verifying it (the handler verifies it). It's only half of the key, next
// to the client IP, so a forged token can't fill another user's bucket.
const sessionUserId = (req) => {
  const token =
    req.headers?.authorization?.replace('Bearer ', '') || req.cookies?.token;
  const userId = token ? jwt.decode(token)?.userId : null;
  return typeof userId === 'string' ? userId.slice(0, 64) : 'none';
};

async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // The local dev admin has no stored password and no database record
  // (localhost + NEXT_PUBLIC_ENABLE_LOCAL_ADMIN only), so unlock it without
  // touching the database — and without requiring a password at all.
  if (hasLocalAdminSession(req)) {
    return res.json({ ok: true });
  }

  const { password } = req.body || {};
  if (typeof password !== 'string' || !password || password.length > 128) {
    return res.status(400).json({ error: 'Password is required' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('verify-password: database unavailable:', error.message);
    return res.status(503).json({ error: 'Unlock is unavailable right now' });
  }

  let sessionUser;
  try {
    sessionUser = await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Not signed in' });
    }
    console.error('verify-password: session lookup failed:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  try {
    // verifyToken drops passwordHash, so load it again for the comparison.
    const user = await User.findById(sessionUser._id);
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).json({ error: 'Wrong password' });
    }
    return res.json({ ok: true });
  } catch (error) {
    console.error('verify-password: check failed:', error.message);
    return res.status(500).json({ error: 'Failed to check password' });
  }
}

// Per IP first, then per IP + account. Only failed unlocks count: a
// correct password clears the per-account bucket, and never adds to the
// per-IP one.
const perSession = withRateLimit(handler, {
  name: 'unlock',
  ...UNLOCK_LIMIT,
  methods: ['POST'],
  resetOnSuccess: true,
  key: (req) => `${clientKey(req)}|${sessionUserId(req)}`,
});

export default withRateLimit(perSession, {
  name: 'unlock-ip',
  ...UNLOCK_IP_LIMIT,
  methods: ['POST'],
  skipSuccessful: true,
});

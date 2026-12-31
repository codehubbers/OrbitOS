import { body } from 'express-validator';
import dbConnect from '../../../lib/mongodb';
import User from '../../../models/User';
import {
  generateToken,
  hasLocalAdminSession,
  verifyTokenWithClaims,
} from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import { authCookie } from '../../../lib/cookies';
import { withRateLimit } from '../../../middleware/withRateLimit';
import { withValidation } from '../../../middleware/withValidation';

// Wrong current passwords per IP. Successes don't count, so a user who
// changes their password a few times isn't locked out, but nobody can use
// this route to guess the current password faster than the login route.
export const CHANGE_PASSWORD_LIMIT = { windowMs: 15 * 60 * 1000, max: 5 };

// Same bounds as register, so a new password is never rejected at login.
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 128;

// Login gives a normal session a 1-day cookie around the default 7-day
// token, and a "remember me" session 30 days for both (see login.js).
// Reissue the same lengths here, so changing a password neither shortens
// a remember-me session to 7 days nor lengthens a normal one to 7 days.
const COOKIE_SECONDS = 24 * 60 * 60;
const REMEMBER_SESSION_SECONDS = 30 * 24 * 60 * 60;

const rules = [
  body('currentPassword')
    .isString()
    .withMessage('Current password must be text')
    .bail()
    .isLength({ min: 1, max: PASSWORD_MAX })
    .withMessage('Current password is required'),
  body('newPassword')
    .isString()
    .withMessage('New password must be text')
    .bail()
    .isLength({ min: PASSWORD_MIN, max: PASSWORD_MAX })
    .withMessage(
      `New password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters`,
    )
    .bail()
    .custom((value, { req }) => value !== req.body.currentPassword)
    .withMessage('New password must be different from the current one'),
];

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // The local admin is a fixed dev-only account with no stored password,
  // and may run without a database, so answer before connecting.
  if (hasLocalAdminSession(req)) {
    return res
      .status(400)
      .json({ error: 'The local admin account has no password to change' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Change password: database unavailable:', error.message);
    return res.status(503).json({ error: 'Account storage is unavailable' });
  }

  let sessionUser;
  let sessionClaims;
  try {
    ({ user: sessionUser, claims: sessionClaims } =
      await verifyTokenWithClaims(req));
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    console.error('Change password: could not verify session:', error.message);
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  try {
    const { currentPassword, newPassword } = req.body;
    // verifyToken drops passwordHash, so load the user again for the check.
    const user = await User.findById(sessionUser._id);
    if (!user || !user.isActive) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!(await user.comparePassword(currentPassword))) {
      return res.status(400).json({
        error: 'Current password is incorrect',
        details: [
          {
            field: 'currentPassword',
            message: 'Current password is incorrect',
          },
        ],
      });
    }

    // The pre-save hook hashes it. passwordChangedAt signs out every other
    // session: verifyToken rejects tokens issued before it.
    user.passwordHash = newPassword;
    user.passwordChangedAt = new Date();
    await user.save();

    // Keep this session signed in with a token issued after the change,
    // at the same lengths login gave it (see the constants above).
    const rememberMe = sessionClaims?.rememberMe === true;
    const cookieSeconds = rememberMe
      ? REMEMBER_SESSION_SECONDS
      : COOKIE_SECONDS;
    const token = rememberMe
      ? generateToken(user._id, REMEMBER_SESSION_SECONDS, {
          rememberMe: true,
        })
      : generateToken(user._id);
    res.setHeader('Set-Cookie', authCookie(token, cookieSeconds));
    return res.json({ message: 'Password changed' });
  } catch (error) {
    console.error('Change password: save failed:', error.message);
    return res.status(500).json({ error: 'Failed to change password' });
  }
}

export default withRateLimit(withValidation(rules)(handler), {
  name: 'change-password',
  ...CHANGE_PASSWORD_LIMIT,
  methods: ['POST'],
  skipSuccessful: true,
});

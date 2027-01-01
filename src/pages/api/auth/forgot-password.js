import { body } from 'express-validator';
import dbConnect from '../../../lib/mongodb';
import User from '../../../models/User';
import { sendPasswordResetEmail } from '../../../lib/mailer';
import {
  RESET_TOKEN_TTL_MS,
  generateResetToken,
  hashResetToken,
  resetUrlFor,
} from '../../../lib/passwordReset';
import { withRateLimit } from '../../../middleware/withRateLimit';
import { withValidation } from '../../../middleware/withValidation';

// Every response to a well-formed request is the same, whether or not the
// email is registered, so this route cannot be used to learn which
// addresses have accounts.
const MESSAGE =
  'If an account with that email exists, a password reset link has been sent.';

const rules = [
  body('email')
    .isString()
    .withMessage('Email must be text')
    .bail()
    .trim()
    .toLowerCase()
    .isEmail()
    .withMessage('Enter a valid email address')
    .isLength({ max: 254 }),
];

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Forgot password: database unavailable:', error.message);
    return res.status(503).json({ error: 'Account storage is unavailable' });
  }

  let user;
  try {
    user = await User.findOne({ email: req.body.email, isActive: true });
  } catch (error) {
    console.error('Forgot password: lookup failed:', error.message);
    return res.status(500).json({ error: 'Failed to process request' });
  }

  let devResetToken;
  if (user) {
    const token = generateResetToken();
    user.passwordResetTokenHash = hashResetToken(token);
    user.passwordResetExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
    try {
      await user.save();
    } catch (error) {
      console.error('Forgot password: save failed:', error.message);
      return res.status(500).json({ error: 'Failed to process request' });
    }

    try {
      await sendPasswordResetEmail(user.email, token, resetUrlFor(req, token));
    } catch (error) {
      // The link is logged/mailed best-effort; failing the request here
      // would tell the caller the account exists.
      console.error('Forgot password: email failed:', error.message);
    }

    // Development only (local sign-in has no mailbox to read): hand the
    // code back so the flow can be tried end to end. Never in production.
    if (process.env.NODE_ENV === 'development') {
      devResetToken = token;
    }
  }

  return res
    .status(200)
    .json({ message: MESSAGE, ...(devResetToken ? { devResetToken } : {}) });
}

// Counts every request, successful or not: each one sends mail and
// replaces the outstanding code, so successful requests must count too.
export default withRateLimit(withValidation(rules)(handler), {
  name: 'forgot-password',
  windowMs: 15 * 60 * 1000,
  max: 5,
  methods: ['POST'],
});

import { body } from 'express-validator';
import dbConnect from '../../../lib/mongodb';
import User from '../../../models/User';
import { isSmtpConfigured, sendPasswordResetEmail } from '../../../lib/mailer';
import {
  RESET_TOKEN_TTL_MS,
  generateResetToken,
  hashResetToken,
  resetUrlFor,
} from '../../../lib/passwordReset';
import { clientKey, withRateLimit } from '../../../middleware/withRateLimit';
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

  // Production with no SMTP: nobody can receive a code, so refuse for
  // every address alike instead of logging codes nobody should see or
  // telling the user an email is on its way. Development keeps the
  // log-and-return-the-code behaviour below for local testing.
  if (process.env.NODE_ENV === 'production' && !isSmtpConfigured()) {
    return res.status(503).json({
      error: 'Password reset is not available. Please try again later.',
    });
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

    // Fire-and-forget on purpose: awaiting the mail server only for
    // real accounts would let response timing reveal which emails are
    // registered (a ~300 ms mail server vs a ~5 ms miss). Mail is
    // best-effort here; a failure is logged, never surfaced.
    try {
      sendPasswordResetEmail(user.email, token, resetUrlFor(token)).catch(
        (error) => {
          console.error('Forgot password: email failed:', error.message);
        },
      );
    } catch (error) {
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

export const FORGOT_PASSWORD_IP_LIMIT = {
  windowMs: 15 * 60 * 1000,
  max: 5,
};
export const FORGOT_PASSWORD_EMAIL_LIMIT = {
  windowMs: 15 * 60 * 1000,
  max: 3,
};

const emailKey = (req) => {
  const email = req.body?.email;
  // Validation runs after the limiter, so cap the length here: an oversized
  // value shares one bucket instead of making the key arbitrarily large.
  return typeof email === 'string' && email.length <= 254
    ? email.trim().toLowerCase()
    : '';
};

// Rate limits first, then validate, then the handler (as in login.js):
// - per IP: 5 requests / 15 min over all emails. Checked first, so a
//   blocked client creates no per-email buckets.
// - per email: 3 requests / 15 min however many IPs ask, so one address
//   can't be flooded with replacement codes from rotating clients.
// Both count every request, successful or not: each one sends mail and
// replaces the outstanding code, so successful requests must count too.
const perEmail = withRateLimit(withValidation(rules)(handler), {
  name: 'forgot-password-email',
  ...FORGOT_PASSWORD_EMAIL_LIMIT,
  methods: ['POST'],
  key: emailKey,
});

export default withRateLimit(perEmail, {
  name: 'forgot-password',
  ...FORGOT_PASSWORD_IP_LIMIT,
  methods: ['POST'],
  key: clientKey,
});

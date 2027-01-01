import { body } from 'express-validator';
import dbConnect from '../../../lib/mongodb';
import User from '../../../models/User';
import { hashResetToken } from '../../../lib/passwordReset';
import { PASSWORD_MAX, PASSWORD_MIN } from './change-password';
import { withRateLimit } from '../../../middleware/withRateLimit';
import { withValidation } from '../../../middleware/withValidation';

const rules = [
  body('token')
    .isString()
    .withMessage('Reset code must be text')
    .bail()
    .matches(/^[a-f0-9]{64}$/i)
    .withMessage('Enter the reset code from your email'),
  // Same bounds as register/change-password, so a new password chosen
  // here is never rejected at login.
  body('newPassword')
    .isString()
    .withMessage('New password must be text')
    .bail()
    .isLength({ min: PASSWORD_MIN, max: PASSWORD_MAX })
    .withMessage(
      `New password must be ${PASSWORD_MIN}-${PASSWORD_MAX} characters`,
    ),
];

async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await dbConnect();
  } catch (error) {
    console.error('Reset password: database unavailable:', error.message);
    return res.status(503).json({ error: 'Account storage is unavailable' });
  }

  const { token, newPassword } = req.body;

  let user;
  try {
    // Only the hash is stored, and only the newest code is valid: asking
    // for another code replaced this field.
    user = await User.findOne({
      passwordResetTokenHash: hashResetToken(token),
      isActive: true,
    }).select('+passwordResetTokenHash +passwordResetExpiresAt');
  } catch (error) {
    console.error('Reset password: lookup failed:', error.message);
    return res.status(500).json({ error: 'Failed to process request' });
  }

  if (
    !user ||
    !user.passwordResetExpiresAt ||
    user.passwordResetExpiresAt <= new Date()
  ) {
    return res
      .status(400)
      .json({ error: 'This reset link is invalid or has expired' });
  }

  try {
    // The pre-save hook hashes it. passwordChangedAt signs out every
    // other session (verifyToken rejects older tokens), and clearing the
    // reset fields makes the code single-use.
    user.passwordHash = newPassword;
    user.passwordChangedAt = new Date();
    user.passwordResetTokenHash = undefined;
    user.passwordResetExpiresAt = undefined;
    await user.save();
  } catch (error) {
    console.error('Reset password: save failed:', error.message);
    return res.status(500).json({ error: 'Failed to reset password' });
  }

  return res.json({
    message: 'Your password has been reset. Sign in with your new password.',
  });
}

// Counts every attempt, so codes cannot be guessed at full speed.
export default withRateLimit(withValidation(rules)(handler), {
  name: 'reset-password',
  windowMs: 15 * 60 * 1000,
  max: 5,
  methods: ['POST'],
});

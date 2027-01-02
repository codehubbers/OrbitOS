// Outgoing mail for account flows (password reset). One place so the
// routes don't each build a transporter, and so "no SMTP configured" has
// exactly one behaviour: in development the reset code is logged
// server-side (local sign-in has no mailbox to read); anywhere else the
// code is never logged — anyone who can read production logs could
// otherwise take over the account — and the forgot-password route
// refuses the request outright instead of pretending mail was sent.
//
// SMTP_HOST (required for email), SMTP_PORT (default 587, 465 implies
// TLS), SMTP_USER/SMTP_PASS (optional auth), SMTP_FROM (default sender).

import nodemailer from 'nodemailer';

let transporter;

const getTransporter = () => {
  if (!transporter) {
    const port = Number(process.env.SMTP_PORT) || 587;
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port,
      secure: port === 465,
      auth: process.env.SMTP_USER
        ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS || '' }
        : undefined,
    });
  }
  return transporter;
};

export const isSmtpConfigured = () => Boolean(process.env.SMTP_HOST);

/**
 * Sends the password-reset code to the user. Returns true when an email
 * was sent, false when SMTP is not configured. Without SMTP the code is
 * logged only in development; in production it is never written to the
 * logs (and the route refuses to start a reset at all, see
 * forgot-password.js).
 */
export async function sendPasswordResetEmail(email, code, resetUrl) {
  const linkLine = resetUrl ? `\n\nOr open this link: ${resetUrl}` : '';

  if (!isSmtpConfigured()) {
    if (process.env.NODE_ENV === 'development') {
      console.info(
        `[password-reset] SMTP is not configured, so no email was sent. ` +
          `Reset code for ${email}: ${code}${linkLine}`,
      );
    } else {
      console.error(
        '[password-reset] SMTP is not configured, so no reset email was sent.',
      );
    }
    return false;
  }

  await getTransporter().sendMail({
    from: process.env.SMTP_FROM || 'OrbitOS <no-reply@orbitos.localhost>',
    to: email,
    subject: 'Reset your OrbitOS password',
    text:
      `Someone asked to reset the password for this email address on ` +
      `OrbitOS.\n\nYour password reset code is:\n\n${code}\n\n` +
      `Enter it on the forgot-password screen within 1 hour to choose ` +
      `a new password. If you did not ask for this, ignore this email: ` +
      `your password has not changed.${linkLine}`,
  });
  return true;
}

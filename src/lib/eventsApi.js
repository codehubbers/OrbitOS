// Shared plumbing for the /api/events routes (#87): database connect and
// session check, with the same status codes and error shape as the other
// protected routes (503 when the database is down, 401 when not signed in).
import dbConnect from './mongodb';
import { verifyToken } from './auth';
import { isAuthError } from './authErrors';

/**
 * Connects to the database and verifies the session.
 * @returns {Promise<object|null>} the signed-in user, or null after an
 *   error response has already been sent.
 */
export async function getEventsUser(req, res) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('Events API: database unavailable:', error.message);
    res.status(503).json({ error: 'Calendar storage is unavailable' });
    return null;
  }

  try {
    return await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      res.status(401).json({ error: 'Not signed in' });
    } else {
      console.error('Events API: could not verify session:', error.message);
      res.status(500).json({ error: 'Failed to verify session' });
    }
    return null;
  }
}

/** Sends the validation error shape used by withValidation. */
export const sendInvalid = (res, details) =>
  res.status(400).json({ error: 'Invalid request', details });

/** Answers an unexpected error: 400 for a mongoose ValidationError. */
export function sendEventsError(res, error, message) {
  if (error?.name === 'ValidationError') {
    return sendInvalid(
      res,
      Object.values(error.errors || {}).map((e) => ({
        field: e.path,
        message: e.message,
      })),
    );
  }
  console.error('Events API error:', error?.message);
  return res.status(500).json({ error: message });
}

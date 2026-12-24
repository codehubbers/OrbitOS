// Database connect and session check for API routes, with the status codes
// the other protected routes use: 503 when the database is down, 401 only
// when the request isn't signed in, 500 for anything else.
import dbConnect from './mongodb';
import { verifyToken } from './auth';
import { isAuthError } from './authErrors';

/**
 * @returns {Promise<object|null>} the signed-in user, or null after an
 *   error response has already been sent.
 */
export async function getRequestUser(req, res) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('API: database unavailable:', error.message);
    res.status(503).json({ error: 'Storage is unavailable' });
    return null;
  }

  try {
    return await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      res.status(401).json({ error: 'Unauthorized' });
    } else {
      console.error('API: could not verify session:', error.message);
      res.status(500).json({ error: 'Failed to verify session' });
    }
    return null;
  }
}

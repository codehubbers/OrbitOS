// Shared plumbing for the /api/tasks routes (#92): database connect and
// session check, with the same status codes and error shape as the other
// protected routes (503 when the database is down, 401 when not signed in),
// plus the list-ownership and ordering helpers the routes share.
import dbConnect from './mongodb';
import { verifyToken } from './auth';
import { isAuthError } from './authErrors';
import { withRateLimit } from '../middleware/withRateLimit';
import Task from '../models/Task';
import TaskList from '../models/TaskList';

export const UNKNOWN_LIST = { field: 'listId', message: 'List not found' };

// Writes across all /api/tasks routes share one bucket per client. Generous
// for a person ticking off tasks, but stops a script from hammering the
// database.
export const TASKS_WRITE_LIMIT = { windowMs: 60 * 1000, max: 120 };

/** Rate-limits the POST, PUT and DELETE requests of a tasks route. */
export const withTasksRateLimit = (handler) =>
  withRateLimit(handler, {
    name: 'tasks-write',
    methods: ['POST', 'PUT', 'DELETE'],
    ...TASKS_WRITE_LIMIT,
  });

/**
 * Answers 409 when the user already has `limit` documents of this model.
 * @returns {Promise<boolean>} true when the user is at the limit.
 */
export async function atUserLimit(res, Model, user, limit, what) {
  const count = await Model.countDocuments({ userId: user._id });
  if (count < limit) return false;
  res.status(409).json({ error: `You can keep at most ${limit} ${what}` });
  return true;
}

/**
 * Rejects other methods with 405 and an Allow header.
 * @returns {boolean} true when the method is allowed.
 */
export function allowMethods(req, res, methods) {
  if (methods.includes(req.method)) return true;
  res.setHeader('Allow', methods.join(', '));
  res.status(405).json({ error: 'Method not allowed' });
  return false;
}

/**
 * Connects to the database and verifies the session.
 * @returns {Promise<object|null>} the signed-in user, or null after an
 *   error response has already been sent.
 */
export async function getTasksUser(req, res) {
  try {
    await dbConnect();
  } catch (error) {
    console.error('Tasks API: database unavailable:', error.message);
    res.status(503).json({ error: 'Task storage is unavailable' });
    return null;
  }

  try {
    return await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      res.status(401).json({ error: 'Not signed in' });
    } else {
      console.error('Tasks API: could not verify session:', error.message);
      res.status(500).json({ error: 'Failed to verify session' });
    }
    return null;
  }
}

/** Sends the validation error shape used by withValidation. */
export const sendInvalid = (res, details) =>
  res.status(400).json({ error: 'Invalid request', details });

/** Answers an unexpected error: 400 for a mongoose ValidationError. */
export function sendTasksError(res, error, message) {
  if (error?.name === 'ValidationError') {
    return sendInvalid(
      res,
      Object.values(error.errors || {}).map((e) => ({
        field: e.path,
        message: e.message,
      })),
    );
  }
  console.error('Tasks API error:', error?.message);
  return res.status(500).json({ error: message });
}

/** True when the list exists and belongs to the user. */
export async function ownsList(user, listId) {
  return Boolean(await TaskList.exists({ _id: listId, userId: user._id }));
}

/**
 * The order that puts a new task at the end of a list (null: Inbox).
 * Not atomic with the write that follows: two tasks created at the same
 * moment can share an order. They then sort by createdAt, and the next
 * reorder of the list renumbers them.
 */
export async function nextOrder(user, listId) {
  const last = await Task.findOne({ userId: user._id, listId })
    .sort({ order: -1 })
    .select('order')
    .lean();
  return last ? last.order + 1 : 0;
}

// /api/tasks/:id (#92): read, update or delete one of the signed-in user's
// tasks. Every lookup filters on both _id and userId, so someone else's
// task answers 404 exactly like a missing one.
import Task from '../../../models/Task';
import {
  UNKNOWN_LIST,
  allowMethods,
  getTasksUser,
  nextOrder,
  ownsList,
  sendInvalid,
  sendTasksError,
  withTasksRateLimit,
} from '../../../lib/tasksApi';
import { parseTaskInput } from '../../../lib/tasks';
import { OBJECT_ID } from '../../../middleware/withValidation';

const notFound = (res) => res.status(404).json({ error: 'Task not found' });

const sameList = (a, b) => String(a ?? '') === String(b ?? '');

async function updateTask(req, res, user, filter) {
  const { value, errors } = parseTaskInput(req.body, { partial: true });
  if (errors.length) return sendInvalid(res, errors);

  const task = await Task.findOne(filter);
  if (!task) return notFound(res);

  const update = { ...value };
  // Moving to another list: it must be the user's own, and the task goes
  // to the end of it.
  if (value.listId !== undefined && !sameList(value.listId, task.listId)) {
    if (value.listId && !(await ownsList(user, value.listId))) {
      return sendInvalid(res, [UNKNOWN_LIST]);
    }
    update.order = await nextOrder(user, value.listId);
  }

  Object.assign(task, update);
  await task.save();
  return res.status(200).json({ task });
}

async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'PUT', 'DELETE'])) return;

  const user = await getTasksUser(req, res);
  if (!user) return;

  const { id } = req.query;
  // Only a plain ObjectId string reaches the query: never an object such
  // as {"$ne": null}, and malformed ids are simply "not found".
  if (typeof id !== 'string' || !OBJECT_ID.test(id)) return notFound(res);
  const filter = { _id: id, userId: user._id };

  try {
    if (req.method === 'GET') {
      const task = await Task.findOne(filter).lean();
      return task ? res.status(200).json({ task }) : notFound(res);
    }
    if (req.method === 'PUT') return await updateTask(req, res, user, filter);

    const deleted = await Task.findOneAndDelete(filter);
    return deleted
      ? res.status(200).json({ message: 'Task deleted', id })
      : notFound(res);
  } catch (error) {
    return sendTasksError(res, error, 'Failed to process task');
  }
}

export default withTasksRateLimit(handler);

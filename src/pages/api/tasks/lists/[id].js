// /api/tasks/lists/:id (#92): rename or delete one of the signed-in user's
// lists. Someone else's list answers 404 exactly like a missing one.
// Deleting a list deletes the tasks in it.
import Task from '../../../../models/Task';
import TaskList from '../../../../models/TaskList';
import {
  allowMethods,
  getTasksUser,
  sendInvalid,
  sendTasksError,
  withTasksRateLimit,
} from '../../../../lib/tasksApi';
import { parseListInput } from '../../../../lib/tasks';
import { OBJECT_ID } from '../../../../middleware/withValidation';

const notFound = (res) => res.status(404).json({ error: 'List not found' });

async function renameList(req, res, filter) {
  const { value, errors } = parseListInput(req.body);
  if (errors.length) return sendInvalid(res, errors);

  const list = await TaskList.findOne(filter);
  if (!list) return notFound(res);
  list.name = value.name;
  await list.save();
  return res.status(200).json({ list });
}

async function deleteList(res, user, filter) {
  const list = await TaskList.findOne(filter).lean();
  if (!list) return notFound(res);

  // Tasks first: if this fails the list is still there to retry, rather
  // than leaving tasks that point at a list that no longer exists. A task
  // created in this list at the very same moment can still slip through;
  // the To-Do app shows tasks of an unknown list in the Inbox.
  const { deletedCount } = await Task.deleteMany({
    userId: user._id,
    listId: filter._id,
  });
  await TaskList.findOneAndDelete(filter);
  return res.status(200).json({
    message: 'List deleted',
    id: filter._id,
    deletedTasks: deletedCount,
  });
}

async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'PUT', 'DELETE'])) return;

  const user = await getTasksUser(req, res);
  if (!user) return;

  const { id } = req.query;
  if (typeof id !== 'string' || !OBJECT_ID.test(id)) return notFound(res);
  const filter = { _id: id, userId: user._id };

  try {
    if (req.method === 'GET') {
      const list = await TaskList.findOne(filter).lean();
      return list ? res.status(200).json({ list }) : notFound(res);
    }
    if (req.method === 'PUT') return await renameList(req, res, filter);
    return await deleteList(res, user, filter);
  } catch (error) {
    return sendTasksError(res, error, 'Failed to process list');
  }
}

export default withTasksRateLimit(handler);

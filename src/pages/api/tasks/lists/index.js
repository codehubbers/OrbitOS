// /api/tasks/lists (#92): the signed-in user's own To-Do lists.
//
// GET   the user's lists, oldest first
// POST  { name }  -> the new list
import TaskList from '../../../../models/TaskList';
import {
  allowMethods,
  atUserLimit,
  getTasksUser,
  sendInvalid,
  sendTasksError,
  withTasksRateLimit,
} from '../../../../lib/tasksApi';
import { LISTS_LIMIT, parseListInput } from '../../../../lib/tasks';

async function createList(req, res, user) {
  const { value, errors } = parseListInput(req.body);
  if (errors.length) return sendInvalid(res, errors);
  if (await atUserLimit(res, TaskList, user, LISTS_LIMIT, 'lists')) return;

  const list = await TaskList.create({ ...value, userId: user._id });
  return res.status(201).json({ list });
}

async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'POST'])) return;

  const user = await getTasksUser(req, res);
  if (!user) return;

  try {
    if (req.method === 'POST') return await createList(req, res, user);

    const lists = await TaskList.find({ userId: user._id })
      .sort({ createdAt: 1 })
      .limit(LISTS_LIMIT)
      .lean();
    return res.status(200).json({ lists });
  } catch (error) {
    return sendTasksError(res, error, 'Failed to process lists');
  }
}

export default withTasksRateLimit(handler);

// /api/tasks (#92): list and create the signed-in user's tasks.
//
// GET   all of the user's tasks (Inbox and every list), in list order
// POST  { title, notes?, done?, dueDate?, allDay?, reminder?, priority?,
//         listId? }  -> the new task, appended to the end of its list
import Task from '../../../models/Task';
import {
  UNKNOWN_LIST,
  allowMethods,
  atUserLimit,
  getTasksUser,
  nextOrder,
  ownsList,
  sendInvalid,
  sendTasksError,
  withTasksRateLimit,
} from '../../../lib/tasksApi';
import { TASKS_LIST_LIMIT, parseTaskInput } from '../../../lib/tasks';

async function listTasks(res, user) {
  const tasks = await Task.find({ userId: user._id })
    .sort({ order: 1, createdAt: 1 })
    .limit(TASKS_LIST_LIMIT)
    .lean();
  return res.status(200).json({ tasks });
}

async function createTask(req, res, user) {
  const { value, errors } = parseTaskInput(req.body);
  if (errors.length) return sendInvalid(res, errors);

  const listId = value.listId ?? null;
  if (listId && !(await ownsList(user, listId))) {
    return sendInvalid(res, [UNKNOWN_LIST]);
  }
  if (await atUserLimit(res, Task, user, TASKS_LIST_LIMIT, 'tasks')) return;
  const order = await nextOrder(user, listId);
  const task = await Task.create({ ...value, listId, order, userId: user._id });
  return res.status(201).json({ task });
}

async function handler(req, res) {
  if (!allowMethods(req, res, ['GET', 'POST'])) return;

  const user = await getTasksUser(req, res);
  if (!user) return;

  try {
    if (req.method === 'GET') return await listTasks(res, user);
    return await createTask(req, res, user);
  } catch (error) {
    return sendTasksError(res, error, 'Failed to process tasks');
  }
}

export default withTasksRateLimit(handler);

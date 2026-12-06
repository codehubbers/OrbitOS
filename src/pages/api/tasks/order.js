// PUT /api/tasks/order (#92): saves the drag-and-drop order of one list.
//
// Body: { listId: null | "<list id>", ids: ["<task id>", ...] }, every task
// of that list (null is the Inbox) in its new order. If the ids are not
// exactly the user's tasks in that list (a task was added or moved
// elsewhere meanwhile, or an id is someone else's), nothing changes and
// the route answers 409 so the app can reload the list.
import Task from '../../../models/Task';
import {
  UNKNOWN_LIST,
  allowMethods,
  getTasksUser,
  ownsList,
  sendInvalid,
  sendTasksError,
  withTasksRateLimit,
} from '../../../lib/tasksApi';
import { parseOrderInput } from '../../../lib/tasks';

const sameIds = (current, ids) => {
  const known = new Set(current.map((task) => String(task._id)));
  return known.size === ids.length && ids.every((id) => known.has(id));
};

async function saveOrder(res, user, { listId, ids }) {
  if (listId && !(await ownsList(user, listId))) {
    return sendInvalid(res, [UNKNOWN_LIST]);
  }
  const filter = { userId: user._id, listId };
  const current = await Task.find(filter).select('_id').lean();
  if (!sameIds(current, ids)) {
    return res
      .status(409)
      .json({ error: 'The list has changed; reload it and try again' });
  }

  if (ids.length) {
    // listId stays in every filter, so a task moved to another list in the
    // meantime keeps the order it got there.
    await Task.bulkWrite(
      ids.map((id, order) => ({
        updateOne: {
          filter: { ...filter, _id: id },
          update: { $set: { order } },
        },
      })),
    );
  }
  return res.status(200).json({ listId, ids });
}

async function handler(req, res) {
  if (!allowMethods(req, res, ['PUT'])) return;

  const user = await getTasksUser(req, res);
  if (!user) return;

  const { value, errors } = parseOrderInput(req.body);
  if (errors.length) return sendInvalid(res, errors);

  try {
    return await saveOrder(res, user, value);
  } catch (error) {
    return sendTasksError(res, error, 'Failed to save the order');
  }
}

export default withTasksRateLimit(handler);

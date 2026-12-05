/**
 * @fileoverview /api/tasks routes (#92).
 *
 * Task and TaskList are replaced by in-memory models that honour the
 * filters the routes pass, so these tests prove that a user only ever
 * reaches their own tasks and lists (anyone else's answers 404).
 */
import listHandler from '@/pages/api/tasks/index';
import itemHandler from '@/pages/api/tasks/[id]';
import orderHandler from '@/pages/api/tasks/order';
import listsHandler from '@/pages/api/tasks/lists/index';
import listItemHandler from '@/pages/api/tasks/lists/[id]';
import dbConnect from '@/lib/mongodb';
import { verifyToken } from '@/lib/auth';
import { AuthError } from '@/lib/authErrors';
import Task from '@/models/Task';
import TaskList from '@/models/TaskList';
import { LISTS_LIMIT, TASKS_LIST_LIMIT } from '@/lib/tasks';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({ verifyToken: jest.fn() }));
// The write limit has its own test (TasksRateLimit.test.js); here it would
// only make the number of requests in this file matter.
jest.mock('@/middleware/withRateLimit', () => ({
  withRateLimit: (handler) => handler,
}));
jest.mock('@/models/Task', () => ({
  __esModule: true,
  default: require('./helpers/memoryModel').createMemoryModel({
    idPrefix: '1',
    defaults: {
      listId: null,
      notes: '',
      done: false,
      dueDate: null,
      allDay: true,
      reminder: null,
      priority: 0,
      order: 0,
    },
  }),
}));
jest.mock('@/models/TaskList', () => ({
  __esModule: true,
  default: require('./helpers/memoryModel').createMemoryModel({
    idPrefix: '2',
  }),
}));

const ALICE = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', username: 'alice' };
const BOB = { _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', username: 'bob' };
const MISSING_ID = 'cccccccccccccccccccccccc';

function createResponse() {
  const res = {
    statusCode: 200,
    body: undefined,
    headers: {},
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body) => {
      res.body = body;
      return res;
    }),
    setHeader: jest.fn((name, value) => {
      res.headers[name.toLowerCase()] = value;
    }),
  };
  return res;
}

async function call(handler, { method = 'GET', query = {}, body } = {}) {
  const res = createResponse();
  await handler({ method, query, body, headers: {}, cookies: {} }, res);
  return res;
}

const signIn = (user) => verifyToken.mockResolvedValue(user);
const fieldsOf = (res) => (res.body.details || []).map((d) => d.field);
const storedTask = (id) => Task.__store.find((t) => t._id === id);
const addTask = (user, fields = {}) =>
  Task.__insert({ userId: user._id, title: 'Task', ...fields });
const addList = (user, name = 'List') =>
  TaskList.__insert({ userId: user._id, name });

beforeEach(() => {
  jest.clearAllMocks();
  Task.__reset();
  TaskList.__reset();
  dbConnect.mockResolvedValue({});
  signIn(ALICE);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe('authentication and methods', () => {
  const routes = [
    ['/api/tasks', listHandler, {}],
    ['/api/tasks/:id', itemHandler, { id: MISSING_ID }],
    ['/api/tasks/order', orderHandler, {}],
    ['/api/tasks/lists', listsHandler, {}],
    ['/api/tasks/lists/:id', listItemHandler, { id: MISSING_ID }],
  ];
  const allowedMethod = (handler) => (handler === orderHandler ? 'PUT' : 'GET');

  it.each(routes)(
    '%s answers 401 when not signed in',
    async (_, handler, query) => {
      verifyToken.mockRejectedValue(new AuthError('No token'));

      const res = await call(handler, {
        method: allowedMethod(handler),
        query,
      });

      expect(res.statusCode).toBe(401);
    },
  );

  it.each(routes)(
    '%s answers 503 when the database is down',
    async (_, handler, query) => {
      dbConnect.mockRejectedValue(new Error('connection refused'));

      const res = await call(handler, {
        method: allowedMethod(handler),
        query,
      });

      expect(res.statusCode).toBe(503);
    },
  );

  it.each(routes)(
    '%s answers 405 with an Allow header for other methods',
    async (_, handler, query) => {
      const res = await call(handler, { method: 'PATCH', query });

      expect(res.statusCode).toBe(405);
      expect(res.headers.allow).toEqual(expect.any(String));
    },
  );
});

describe('POST /api/tasks', () => {
  it('creates a task in the Inbox for the signed-in user', async () => {
    const res = await call(listHandler, {
      method: 'POST',
      body: { title: '  Buy milk  ', priority: 2 },
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.task).toMatchObject({
      userId: ALICE._id,
      title: 'Buy milk',
      priority: 2,
      listId: null,
      order: 0,
    });
  });

  it('appends each new task to the end of its list', async () => {
    addTask(ALICE, { order: 4 });
    addTask(BOB, { order: 9 });

    const res = await call(listHandler, {
      method: 'POST',
      body: { title: 'Next' },
    });

    expect(res.body.task.order).toBe(5);
  });

  it('ignores userId, _id, order and unknown fields in the body', async () => {
    const res = await call(listHandler, {
      method: 'POST',
      body: {
        title: 'Mine',
        userId: BOB._id,
        _id: MISSING_ID,
        order: 99,
        isAdmin: true,
      },
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.task.userId).toBe(ALICE._id);
    expect(res.body.task._id).not.toBe(MISSING_ID);
    expect(res.body.task.order).toBe(0);
    expect(res.body.task).not.toHaveProperty('isAdmin');
  });

  it('creates a task in one of the user’s own lists', async () => {
    const list = addList(ALICE, 'Work');

    const res = await call(listHandler, {
      method: 'POST',
      body: { title: 'Report', listId: list._id },
    });

    expect(res.statusCode).toBe(201);
    expect(res.body.task.listId).toBe(list._id);
  });

  it('rejects a list that belongs to another user', async () => {
    const bobsList = addList(BOB, 'Secret');

    const res = await call(listHandler, {
      method: 'POST',
      body: { title: 'Sneaky', listId: bobsList._id },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res)).toEqual(['listId']);
    expect(Task.__store).toHaveLength(0);
  });

  it('rejects invalid fields with every problem listed', async () => {
    const res = await call(listHandler, {
      method: 'POST',
      body: {
        title: '',
        priority: 7,
        dueDate: 'not a date',
        listId: { $ne: null },
      },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res).sort()).toEqual([
      'dueDate',
      'listId',
      'priority',
      'title',
    ]);
    expect(Task.create).not.toHaveBeenCalled();
  });
});

describe('GET /api/tasks', () => {
  it("lists only the signed-in user's tasks, in order", async () => {
    addTask(ALICE, { title: 'Second', order: 1 });
    addTask(BOB, { title: 'Not mine', order: 0 });
    addTask(ALICE, { title: 'First', order: 0 });

    const res = await call(listHandler);

    expect(res.statusCode).toBe(200);
    expect(res.body.tasks.map((t) => t.title)).toEqual(['First', 'Second']);
  });
});

describe('/api/tasks/:id', () => {
  it('returns an own task', async () => {
    const task = addTask(ALICE, { title: 'Mine' });

    const res = await call(itemHandler, { query: { id: task._id } });

    expect(res.statusCode).toBe(200);
    expect(res.body.task.title).toBe('Mine');
  });

  it.each([
    ['another user’s task', () => addTask(BOB)._id],
    ['a missing task', () => MISSING_ID],
    ['a malformed id', () => 'not-an-id'],
  ])('answers 404 for %s', async (_, idOf) => {
    const res = await call(itemHandler, { query: { id: idOf() } });

    expect(res.statusCode).toBe(404);
  });

  it('updates whitelisted fields of an own task', async () => {
    const task = addTask(ALICE, { title: 'Draft', order: 3 });

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { done: true, title: 'Final', order: 0, userId: BOB._id },
    });

    expect(res.statusCode).toBe(200);
    expect(storedTask(task._id)).toMatchObject({
      done: true,
      title: 'Final',
      order: 3,
      userId: ALICE._id,
    });
  });

  it('moves a task to the end of another own list', async () => {
    const list = addList(ALICE, 'Work');
    addTask(ALICE, { listId: list._id, order: 6 });
    const task = addTask(ALICE, { order: 0 });

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { listId: list._id },
    });

    expect(res.statusCode).toBe(200);
    expect(storedTask(task._id)).toMatchObject({
      listId: list._id,
      order: 7,
    });
  });

  it('will not move a task into another user’s list', async () => {
    const bobsList = addList(BOB, 'Secret');
    const task = addTask(ALICE);

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { listId: bobsList._id },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res)).toEqual(['listId']);
    expect(storedTask(task._id).listId).toBeNull();
  });

  it('rejects invalid update fields', async () => {
    const task = addTask(ALICE);

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { done: 'yes', reminder: -5 },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res).sort()).toEqual(['done', 'reminder']);
  });

  it("cannot update another user's task", async () => {
    const task = addTask(BOB, { title: 'Bob’s' });

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { title: 'Hacked' },
    });

    expect(res.statusCode).toBe(404);
    expect(storedTask(task._id).title).toBe('Bob’s');
  });

  it('deletes an own task', async () => {
    const task = addTask(ALICE);

    const res = await call(itemHandler, {
      method: 'DELETE',
      query: { id: task._id },
    });

    expect(res.statusCode).toBe(200);
    expect(storedTask(task._id)).toBeUndefined();
  });

  it("cannot delete another user's task", async () => {
    const task = addTask(BOB);

    const res = await call(itemHandler, {
      method: 'DELETE',
      query: { id: task._id },
    });

    expect(res.statusCode).toBe(404);
    expect(storedTask(task._id)).toBeDefined();
  });

  it('turns a mongoose ValidationError into 400', async () => {
    const task = addTask(ALICE);
    task.save.mockRejectedValueOnce(
      Object.assign(new Error('invalid'), {
        name: 'ValidationError',
        errors: { title: { path: 'title', message: 'too long' } },
      }),
    );

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { title: 'Fine here' },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res)).toEqual(['title']);
  });
});

describe('PUT /api/tasks/order', () => {
  it('saves the new order of every task in a list', async () => {
    const a = addTask(ALICE, { order: 0 });
    const b = addTask(ALICE, { order: 1 });
    const c = addTask(ALICE, { order: 2 });

    const res = await call(orderHandler, {
      method: 'PUT',
      body: { listId: null, ids: [c._id, a._id, b._id] },
    });

    expect(res.statusCode).toBe(200);
    expect([a, b, c].map((t) => storedTask(t._id).order)).toEqual([1, 2, 0]);
  });

  it('answers 409 and changes nothing when the ids are not exactly the list', async () => {
    const a = addTask(ALICE, { order: 0 });
    const b = addTask(ALICE, { order: 1 });
    const bobs = addTask(BOB, { order: 0 });

    const missing = await call(orderHandler, {
      method: 'PUT',
      body: { listId: null, ids: [b._id] },
    });
    const foreign = await call(orderHandler, {
      method: 'PUT',
      body: { listId: null, ids: [b._id, a._id, bobs._id] },
    });

    expect(missing.statusCode).toBe(409);
    expect(foreign.statusCode).toBe(409);
    expect(Task.bulkWrite).not.toHaveBeenCalled();
    expect(storedTask(bobs._id).order).toBe(0);
  });

  it('rejects a malformed body', async () => {
    const id = addTask(ALICE)._id;

    const res = await call(orderHandler, {
      method: 'PUT',
      body: { listId: 'inbox', ids: [id, id] },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res).sort()).toEqual(['ids', 'listId']);
  });
});

describe('/api/tasks/lists', () => {
  it('creates a list and lists only the user’s own lists', async () => {
    addList(BOB, 'Bob’s');

    const created = await call(listsHandler, {
      method: 'POST',
      body: { name: '  Groceries ', userId: BOB._id },
    });
    const listed = await call(listsHandler);

    expect(created.statusCode).toBe(201);
    expect(created.body.list).toMatchObject({
      name: 'Groceries',
      userId: ALICE._id,
    });
    expect(listed.body.lists.map((l) => l.name)).toEqual(['Groceries']);
  });

  it('requires a list name', async () => {
    const res = await call(listsHandler, {
      method: 'POST',
      body: { name: '   ' },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res)).toEqual(['name']);
  });

  it('renames an own list but not another user’s', async () => {
    const mine = addList(ALICE, 'Old');
    const bobs = addList(BOB, 'Bob’s');

    const renamed = await call(listItemHandler, {
      method: 'PUT',
      query: { id: mine._id },
      body: { name: 'New' },
    });
    const refused = await call(listItemHandler, {
      method: 'PUT',
      query: { id: bobs._id },
      body: { name: 'Hacked' },
    });

    expect(renamed.statusCode).toBe(200);
    expect(renamed.body.list.name).toBe('New');
    expect(refused.statusCode).toBe(404);
    expect(TaskList.__store.find((l) => l._id === bobs._id).name).toBe('Bob’s');
  });

  it('deletes an own list together with its tasks only', async () => {
    const list = addList(ALICE, 'Done soon');
    const inList = addTask(ALICE, { listId: list._id });
    const inInbox = addTask(ALICE);

    const res = await call(listItemHandler, {
      method: 'DELETE',
      query: { id: list._id },
    });

    expect(res.statusCode).toBe(200);
    expect(res.body.deletedTasks).toBe(1);
    expect(TaskList.__store).toHaveLength(0);
    expect(storedTask(inList._id)).toBeUndefined();
    expect(storedTask(inInbox._id)).toBeDefined();
  });

  it("cannot delete another user's list or its tasks", async () => {
    const bobs = addList(BOB, 'Bob’s');
    const task = addTask(BOB, { listId: bobs._id });

    const res = await call(listItemHandler, {
      method: 'DELETE',
      query: { id: bobs._id },
    });

    expect(res.statusCode).toBe(404);
    expect(TaskList.__store).toHaveLength(1);
    expect(storedTask(task._id)).toBeDefined();
    expect(Task.deleteMany).not.toHaveBeenCalled();
  });

  it("answers 404 when reading another user's list", async () => {
    const bobs = addList(BOB, 'Bob’s');

    const res = await call(listItemHandler, { query: { id: bobs._id } });

    expect(res.statusCode).toBe(404);
  });
});

describe('per-user limits', () => {
  it('refuses a new task once the user has the maximum', async () => {
    for (let i = 0; i < TASKS_LIST_LIMIT; i += 1) addTask(ALICE, { order: i });

    const refused = await call(listHandler, {
      method: 'POST',
      body: { title: 'One too many' },
    });
    signIn(BOB);
    const othersStillFine = await call(listHandler, {
      method: 'POST',
      body: { title: 'Bob has room' },
    });

    expect(refused.statusCode).toBe(409);
    expect(othersStillFine.statusCode).toBe(201);
  });

  it('refuses a new list once the user has the maximum', async () => {
    for (let i = 0; i < LISTS_LIMIT; i += 1) addList(ALICE, `List ${i}`);

    const res = await call(listsHandler, {
      method: 'POST',
      body: { name: 'One too many' },
    });

    expect(res.statusCode).toBe(409);
    expect(TaskList.__store).toHaveLength(LISTS_LIMIT);
  });
});

describe('moving and reordering edge cases', () => {
  it('moves a task back to the end of the Inbox with listId null', async () => {
    const list = addList(ALICE, 'Work');
    addTask(ALICE, { order: 2 });
    const task = addTask(ALICE, { listId: list._id, order: 0 });

    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { listId: null },
    });

    expect(res.statusCode).toBe(200);
    expect(storedTask(task._id)).toMatchObject({ listId: null, order: 3 });
  });

  it('keeps the order when the list does not change', async () => {
    const list = addList(ALICE, 'Work');
    const task = addTask(ALICE, { listId: list._id, order: 4 });

    const same = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: { listId: list._id, title: 'Renamed' },
    });
    const empty = await call(itemHandler, {
      method: 'PUT',
      query: { id: task._id },
      body: {},
    });

    expect(same.statusCode).toBe(200);
    expect(empty.statusCode).toBe(200);
    expect(storedTask(task._id)).toMatchObject({ title: 'Renamed', order: 4 });
  });

  it('reorders the tasks of a custom list, accepting upper-case ids', async () => {
    const list = addList(ALICE, 'Work');
    const a = addTask(ALICE, { listId: list._id, order: 0 });
    const b = addTask(ALICE, { listId: list._id, order: 1 });
    const inbox = addTask(ALICE, { order: 0 });

    const res = await call(orderHandler, {
      method: 'PUT',
      body: { listId: list._id, ids: [b._id.toUpperCase(), a._id] },
    });

    expect(res.statusCode).toBe(200);
    expect(storedTask(a._id).order).toBe(1);
    expect(storedTask(b._id).order).toBe(0);
    expect(storedTask(inbox._id).order).toBe(0);
  });

  it('answers 409 when the ids belong to a different list', async () => {
    const list = addList(ALICE, 'Work');
    const inbox = addTask(ALICE);

    const res = await call(orderHandler, {
      method: 'PUT',
      body: { listId: list._id, ids: [inbox._id] },
    });

    expect(res.statusCode).toBe(409);
  });

  it('rejects reordering a list the user does not own', async () => {
    const bobs = addList(BOB, 'Bob’s');

    const res = await call(orderHandler, {
      method: 'PUT',
      body: { listId: bobs._id, ids: [] },
    });

    expect(res.statusCode).toBe(400);
    expect(fieldsOf(res)).toEqual(['listId']);
  });
});

describe('unexpected errors', () => {
  it('answers 500 without leaking the error', async () => {
    Task.find.mockImplementationOnce(() => {
      throw new Error('secret connection string');
    });

    const res = await call(listHandler);

    expect(res.statusCode).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain('secret');
  });

  it('answers 500 when the session check fails for another reason', async () => {
    verifyToken.mockRejectedValue(new Error('JWT library exploded'));

    const res = await call(listHandler);

    expect(res.statusCode).toBe(500);
    expect(res.body.error).toBe('Failed to verify session');
  });
});

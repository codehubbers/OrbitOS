// useTasks (#92): the To-Do app's data. Changes show at once and roll back
// to what the server last confirmed when a request fails.
import { act, renderHook, waitFor } from '@testing-library/react';
import useTasks from '@/hooks/useTasks';
import { TASKS_CHANGED_EVENT } from '@/hooks/useTaskReminders';

const id = (n) => n.toString(16).padStart(24, '0');
const A = id(1);
const B = id(2);
const C = id(3);
const WORK = id(100);

const serverTask = (_id, fields = {}) => ({
  _id,
  title: `Task ${_id.slice(-1)}`,
  notes: '',
  done: false,
  listId: null,
  dueDate: null,
  allDay: true,
  reminder: null,
  priority: 0,
  order: 0,
  ...fields,
});

const json = (status, body) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  });

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

let routes;
let initialTasks;
let initialLists;

beforeEach(() => {
  initialTasks = [
    serverTask(A, { order: 0 }),
    serverTask(B, { order: 1 }),
    serverTask(C, { listId: WORK, order: 0 }),
  ];
  initialLists = [{ _id: WORK, name: 'Work' }];
  routes = [];
  global.fetch = jest.fn((url, options = {}) => {
    const method = options.method || 'GET';
    const route = routes.find((r) => r.method === method && r.url === url);
    if (route) return route.respond(options);
    if (method === 'GET' && url === '/api/tasks') {
      return json(200, { tasks: initialTasks });
    }
    if (method === 'GET' && url === '/api/tasks/lists') {
      return json(200, { lists: initialLists });
    }
    throw new Error(`Unexpected ${method} ${url}`);
  });
});

afterEach(() => {
  delete global.fetch;
});

const on = (method, url, respond) => routes.push({ method, url, respond });
const bodyOf = (call) => JSON.parse(call[1].body);
const callsTo = (method, url) =>
  global.fetch.mock.calls.filter(
    ([u, o = {}]) => u === url && (o.method || 'GET') === method,
  );

async function setup() {
  const hook = renderHook(() => useTasks());
  await waitFor(() => expect(hook.result.current.status).toBe('ready'));
  return hook;
}

const taskIn = (hook, taskId) =>
  hook.result.current.tasks.find((t) => t._id === taskId);

it('loads the tasks and lists', async () => {
  const { result } = await setup();
  expect(result.current.tasks).toHaveLength(3);
  expect(result.current.lists).toEqual(initialLists);
});

it('reports why loading failed', async () => {
  initialTasks = null;
  on('GET', '/api/tasks', () => json(401, { error: 'Not signed in' }));
  const { result } = renderHook(() => useTasks());
  await waitFor(() => expect(result.current.status).toBe('error'));
  expect(result.current.loadError).toBe(401);
});

describe('addTask', () => {
  it('shows the task at once, then swaps in the saved one', async () => {
    const hook = await setup();
    const saved = deferred();
    on('POST', '/api/tasks', () => saved.promise);

    let done;
    act(() => {
      done = hook.result.current.addTask({ title: 'New', listId: null });
    });
    const pending = hook.result.current.tasks.find((t) => t.title === 'New');
    expect(pending).toMatchObject({ pending: true, order: 2, listId: null });
    expect(bodyOf(callsTo('POST', '/api/tasks')[0])).toEqual({
      title: 'New',
      listId: null,
    });

    const created = serverTask(id(9), { title: 'New', order: 2 });
    await act(async () => {
      saved.resolve(json(201, { task: created }).then((r) => r));
      await done;
    });
    expect(hook.result.current.tasks.find((t) => t.title === 'New')).toEqual(
      created,
    );
  });

  it('takes the task away again if the server refuses it', async () => {
    const hook = await setup();
    on('POST', '/api/tasks', () => json(409, { error: 'limit' }));

    await act(async () => {
      await hook.result.current.addTask({ title: 'New', listId: null });
    });
    expect(hook.result.current.tasks).toHaveLength(3);
    expect(hook.result.current.error).toMatchObject({
      key: 'todo.errors.limit',
    });
  });

  it('keeps a task being saved through a reload', async () => {
    const hook = await setup();
    const saved = deferred();
    on('POST', '/api/tasks', () => saved.promise);
    on('PUT', '/api/tasks/order', () => json(409, { error: 'changed' }));

    let done;
    act(() => {
      done = hook.result.current.addTask({ title: 'New', listId: WORK });
    });
    // A 409 on another list's order reloads everything meanwhile.
    await act(async () => {
      await hook.result.current.saveOrder(null, [B, A]);
    });
    expect(
      hook.result.current.tasks.find((t) => t.title === 'New'),
    ).toBeTruthy();

    const created = serverTask(id(9), { title: 'New', listId: WORK });
    await act(async () => {
      saved.resolve(json(201, { task: created }));
      await done;
    });
    expect(hook.result.current.tasks.filter((t) => t.title === 'New')).toEqual([
      created,
    ]);
  });
});

describe('updateTask', () => {
  it('rolls back to the saved task when the change fails', async () => {
    const hook = await setup();
    const reply = deferred();
    on('PUT', `/api/tasks/${A}`, () => reply.promise);

    let done;
    act(() => {
      done = hook.result.current.updateTask(A, { done: true });
    });
    expect(taskIn(hook, A).done).toBe(true);

    await act(async () => {
      reply.resolve(json(500, { error: 'boom' }));
      await done;
    });
    expect(taskIn(hook, A).done).toBe(false);
    expect(hook.result.current.error).toMatchObject({
      key: 'todo.errors.save',
    });
  });

  it('keeps an earlier change that saved when a later one fails', async () => {
    const hook = await setup();
    const first = deferred();
    const second = deferred();
    let call = 0;
    on('PUT', `/api/tasks/${A}`, () => {
      call += 1;
      return call === 1 ? first.promise : second.promise;
    });

    let p1;
    let p2;
    act(() => {
      p1 = hook.result.current.updateTask(A, { done: true });
      p2 = hook.result.current.updateTask(A, { title: 'Renamed' });
    });
    expect(taskIn(hook, A)).toMatchObject({ done: true, title: 'Renamed' });

    await act(async () => {
      first.resolve(json(200, { task: serverTask(A, { done: true }) }));
      await p1;
    });
    // The newer change is still in flight, so it stays on screen.
    expect(taskIn(hook, A)).toMatchObject({ done: true, title: 'Renamed' });

    await act(async () => {
      second.resolve(json(500, { error: 'boom' }));
      await p2;
    });
    expect(taskIn(hook, A)).toMatchObject({ done: true, title: 'Task 1' });
  });

  it('keeps a change that saved even when a later one failed first', async () => {
    const hook = await setup();
    const slow = deferred();
    let call = 0;
    on('PUT', `/api/tasks/${A}`, () => {
      call += 1;
      return call === 1 ? slow.promise : json(500, { error: 'boom' });
    });

    let p1;
    let p2;
    act(() => {
      p1 = hook.result.current.updateTask(A, { done: true });
      p2 = hook.result.current.updateTask(A, { title: 'Renamed' });
    });
    await act(async () => {
      await p2;
    });
    // The rename is undone; the tick, still in flight, stays.
    expect(taskIn(hook, A)).toMatchObject({ done: true, title: 'Task 1' });

    await act(async () => {
      slow.resolve(json(200, { task: serverTask(A, { done: true }) }));
      await p1;
    });
    expect(taskIn(hook, A)).toMatchObject({ done: true, title: 'Task 1' });
  });

  it('undoes a failed edit but keeps a reorder still being saved', async () => {
    const hook = await setup();
    const order = deferred();
    on('PUT', `/api/tasks/${A}`, () => json(500, { error: 'boom' }));
    on('PUT', '/api/tasks/order', () => order.promise);

    let edit;
    let reorder;
    act(() => {
      edit = hook.result.current.updateTask(A, { done: true });
      reorder = hook.result.current.saveOrder(null, [B, A]);
    });
    await act(async () => {
      await edit;
    });
    expect(taskIn(hook, A)).toMatchObject({ done: false, order: 1 });

    await act(async () => {
      order.resolve(json(200, { listId: null, ids: [B, A] }));
      await reorder;
    });
    expect(taskIn(hook, A)).toMatchObject({ done: false, order: 1 });
    expect(taskIn(hook, B).order).toBe(0);
  });

  it("keeps the new order when an older edit's reply comes back", async () => {
    const hook = await setup();
    const edit = deferred();
    on('PUT', `/api/tasks/${A}`, () => edit.promise);
    on('PUT', '/api/tasks/order', (options) =>
      json(200, JSON.parse(options.body)),
    );

    let pending;
    act(() => {
      pending = hook.result.current.updateTask(A, { title: 'Renamed' });
    });
    await act(async () => {
      await hook.result.current.saveOrder(null, [B, A]);
    });
    // The edit was answered with the order from before the reorder.
    await act(async () => {
      edit.resolve(
        json(200, { task: serverTask(A, { title: 'Renamed', order: 0 }) }),
      );
      await pending;
    });
    expect(taskIn(hook, A)).toMatchObject({ title: 'Renamed', order: 1 });
  });

  it('moves a task to the end of another list', async () => {
    const hook = await setup();
    on('PUT', `/api/tasks/${A}`, (options) =>
      json(200, {
        task: serverTask(A, { ...JSON.parse(options.body), order: 1 }),
      }),
    );

    await act(async () => {
      await hook.result.current.updateTask(A, { listId: WORK });
    });
    expect(taskIn(hook, A)).toMatchObject({ listId: WORK, order: 1 });
  });

  it('drops a task that was deleted somewhere else', async () => {
    const hook = await setup();
    on('PUT', `/api/tasks/${A}`, () => json(404, { error: 'Task not found' }));

    await act(async () => {
      await hook.result.current.updateTask(A, { done: true });
    });
    expect(taskIn(hook, A)).toBeUndefined();
    expect(hook.result.current.error).toMatchObject({
      key: 'todo.errors.gone',
    });
  });
});

describe('deleteTask', () => {
  it('puts the task back when the delete fails', async () => {
    const hook = await setup();
    on('DELETE', `/api/tasks/${A}`, () => json(503, { error: 'down' }));

    await act(async () => {
      await hook.result.current.deleteTask(A);
    });
    expect(taskIn(hook, A)).toBeDefined();
    expect(hook.result.current.error).toMatchObject({
      key: 'todo.errors.unavailable',
    });
  });

  it('removes the task and tells the reminders', async () => {
    const hook = await setup();
    const changed = jest.fn();
    window.addEventListener(TASKS_CHANGED_EVENT, changed);
    on('DELETE', `/api/tasks/${A}`, () => json(200, { id: A }));

    await act(async () => {
      await hook.result.current.deleteTask(A);
    });
    window.removeEventListener(TASKS_CHANGED_EVENT, changed);
    expect(taskIn(hook, A)).toBeUndefined();
    expect(changed).toHaveBeenCalledTimes(1);
  });

  it('never brings back a task deleted while a change to it was saving', async () => {
    const hook = await setup();
    const edit = deferred();
    on('PUT', `/api/tasks/${A}`, () => edit.promise);
    on('DELETE', `/api/tasks/${A}`, () => json(200, { id: A }));

    let pending;
    act(() => {
      pending = hook.result.current.updateTask(A, { done: true });
    });
    await act(async () => {
      await hook.result.current.deleteTask(A);
    });
    // The server handled the edit before the delete, so it answers 200.
    await act(async () => {
      edit.resolve(json(200, { task: serverTask(A, { done: true }) }));
      await pending;
    });
    expect(taskIn(hook, A)).toBeUndefined();
    expect(hook.result.current.error).toBeNull();
  });

  it('says nothing when a change finds its task already deleted by the user', async () => {
    const hook = await setup();
    const removal = deferred();
    on('PUT', `/api/tasks/${A}`, () => json(404, { error: 'Task not found' }));
    on('DELETE', `/api/tasks/${A}`, () => removal.promise);

    let deleting;
    act(() => {
      deleting = hook.result.current.deleteTask(A);
    });
    await act(async () => {
      await hook.result.current.updateTask(A, { done: true });
    });
    await act(async () => {
      removal.resolve(json(200, { id: A }));
      await deleting;
    });
    expect(taskIn(hook, A)).toBeUndefined();
    expect(hook.result.current.error).toBeNull();
  });
});

describe('saveOrder', () => {
  it('reorders at once and saves the whole list', async () => {
    const hook = await setup();
    on('PUT', '/api/tasks/order', (options) =>
      json(200, JSON.parse(options.body)),
    );

    await act(async () => {
      await hook.result.current.saveOrder(null, [B, A]);
    });
    expect(taskIn(hook, B).order).toBe(0);
    expect(taskIn(hook, A).order).toBe(1);
    expect(bodyOf(callsTo('PUT', '/api/tasks/order')[0])).toEqual({
      listId: null,
      ids: [B, A],
    });
  });

  it('restores the old order when saving fails', async () => {
    const hook = await setup();
    on('PUT', '/api/tasks/order', () => json(500, { error: 'boom' }));

    await act(async () => {
      await hook.result.current.saveOrder(null, [B, A]);
    });
    expect(taskIn(hook, A).order).toBe(0);
    expect(taskIn(hook, B).order).toBe(1);
  });

  it('reloads when the list changed elsewhere', async () => {
    const hook = await setup();
    on('PUT', '/api/tasks/order', () => json(409, { error: 'changed' }));
    initialTasks = [...initialTasks, serverTask(id(4), { order: 2 })];

    await act(async () => {
      await hook.result.current.saveOrder(null, [B, A]);
    });
    expect(hook.result.current.tasks).toHaveLength(4);
    expect(hook.result.current.error).toMatchObject({
      key: 'todo.errors.listChanged',
    });
  });

  it('waits for new tasks to be saved before saving an order', async () => {
    const hook = await setup();
    await act(async () => {
      await hook.result.current.saveOrder(null, ['tmp-1', A]);
    });
    expect(callsTo('PUT', '/api/tasks/order')).toHaveLength(0);
  });

  it('sends only the newest order while one is being saved', async () => {
    const hook = await setup();
    const first = deferred();
    let call = 0;
    on('PUT', '/api/tasks/order', (options) => {
      call += 1;
      return call === 1 ? first.promise : json(200, JSON.parse(options.body));
    });

    let saves;
    act(() => {
      saves = [
        hook.result.current.saveOrder(null, [B, A]),
        hook.result.current.saveOrder(null, [A, B]),
        hook.result.current.saveOrder(null, [B, A]),
      ];
    });
    expect(callsTo('PUT', '/api/tasks/order')).toHaveLength(1);

    await act(async () => {
      first.resolve(json(200, { listId: null, ids: [B, A] }));
      await Promise.all(saves);
    });
    // The second save was replaced by the third before it was sent.
    expect(
      callsTo('PUT', '/api/tasks/order').map((call) => bodyOf(call).ids),
    ).toEqual([
      [B, A],
      [B, A],
    ]);
    expect(taskIn(hook, B).order).toBe(0);
    expect(taskIn(hook, A).order).toBe(1);
  });

  it('keeps a saved order even when an edit sent before it answers later', async () => {
    const hook = await setup();
    const first = deferred();
    const second = deferred();
    const edit = deferred();
    let call = 0;
    on('PUT', '/api/tasks/order', () => {
      call += 1;
      return call === 1 ? first.promise : second.promise;
    });
    on('PUT', `/api/tasks/${A}`, () => edit.promise);

    let saves;
    let editing;
    act(() => {
      saves = [
        hook.result.current.saveOrder(null, [B, A]),
        hook.result.current.saveOrder(null, [A, B]), // waits for the first
      ];
      editing = hook.result.current.updateTask(A, { done: true });
    });
    await act(async () => {
      first.resolve(json(200, { listId: null, ids: [B, A] }));
      await saves[0];
    });
    // The edit reached the server between the two saves.
    await act(async () => {
      edit.resolve(
        json(200, { task: serverTask(A, { done: true, order: 1 }) }),
      );
      await editing;
    });
    await act(async () => {
      second.resolve(json(200, { listId: null, ids: [A, B] }));
      await saves[1];
    });
    expect(taskIn(hook, A)).toMatchObject({ done: true, order: 0 });
    expect(taskIn(hook, B).order).toBe(1);
  });
});

describe('reload', () => {
  it('keeps a change that saved while the reload was in flight', async () => {
    const hook = await setup();
    const stale = deferred();
    on('GET', '/api/tasks', () => stale.promise);
    on('PUT', `/api/tasks/${A}`, () =>
      json(200, { task: serverTask(A, { title: 'Renamed' }) }),
    );

    let reloading;
    act(() => {
      reloading = hook.result.current.reload();
    });
    await act(async () => {
      await hook.result.current.updateTask(A, { title: 'Renamed' });
    });
    // The server read the tasks before the rename.
    await act(async () => {
      stale.resolve(json(200, { tasks: initialTasks }));
      await reloading;
    });
    expect(taskIn(hook, A).title).toBe('Renamed');
  });

  it('keeps a task created while the reload was in flight', async () => {
    const hook = await setup();
    const stale = deferred();
    const created = serverTask(id(9), { title: 'New', order: 2 });
    on('GET', '/api/tasks', () => stale.promise);
    on('POST', '/api/tasks', () => json(201, { task: created }));

    let reloading;
    act(() => {
      reloading = hook.result.current.reload();
    });
    await act(async () => {
      await hook.result.current.addTask({ title: 'New', listId: null });
    });
    await act(async () => {
      stale.resolve(json(200, { tasks: initialTasks }));
      await reloading;
    });
    expect(hook.result.current.tasks.filter((t) => t.title === 'New')).toEqual([
      created,
    ]);
  });

  it('still drops what was deleted elsewhere', async () => {
    const hook = await setup();
    initialTasks = initialTasks.filter((t) => t._id !== B);
    await act(async () => {
      await hook.result.current.reload();
    });
    expect(taskIn(hook, B)).toBeUndefined();
    expect(hook.result.current.tasks).toHaveLength(2);
  });
});

describe('lists', () => {
  it('adds a list and returns the saved one', async () => {
    const hook = await setup();
    const list = { _id: id(101), name: 'Home' };
    on('POST', '/api/tasks/lists', () => json(201, { list }));

    let saved;
    await act(async () => {
      saved = await hook.result.current.addList('Home');
    });
    expect(saved).toEqual(list);
    expect(hook.result.current.lists).toEqual([...initialLists, list]);
  });

  it('renames a list and rolls the name back on failure', async () => {
    const hook = await setup();
    on('PUT', `/api/tasks/lists/${WORK}`, () => json(500, { error: 'boom' }));

    await act(async () => {
      await hook.result.current.renameList(WORK, 'Job');
    });
    expect(hook.result.current.lists[0].name).toBe('Work');
  });

  it('hides a list and its tasks while deleting, and reloads on failure', async () => {
    initialLists = [...initialLists, { _id: id(101), name: 'Home' }];
    const hook = await setup();
    const reply = deferred();
    on('DELETE', `/api/tasks/lists/${WORK}`, () => reply.promise);

    let done;
    act(() => {
      done = hook.result.current.deleteList(WORK);
    });
    expect(hook.result.current.lists.map((l) => l.name)).toEqual(['Home']);
    expect(taskIn(hook, C)).toBeUndefined();

    // The server had already removed the tasks when the list delete failed.
    initialTasks = initialTasks.filter((t) => t._id !== C);
    await act(async () => {
      reply.resolve(json(500, { error: 'boom' }));
      await done;
    });
    expect(hook.result.current.lists).toEqual(initialLists);
    expect(taskIn(hook, C)).toBeUndefined();
    expect(hook.result.current.error).toMatchObject({
      key: 'todo.errors.save',
    });
  });

  it('keeps a list deleted elsewhere gone', async () => {
    const hook = await setup();
    on('DELETE', `/api/tasks/lists/${WORK}`, () =>
      json(404, { error: 'List not found' }),
    );

    await act(async () => {
      await hook.result.current.deleteList(WORK);
    });
    expect(hook.result.current.lists).toEqual([]);
    expect(taskIn(hook, C)).toBeUndefined();
    expect(hook.result.current.error).toBeNull();
  });
});

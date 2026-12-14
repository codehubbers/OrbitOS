// Data for the To-Do app (#92): the signed-in user's tasks and lists from
// /api/tasks, changed with optimistic updates. Every change shows at once;
// if the server refuses it, only that change is undone (see
// src/lib/optimisticItems.js), and an error says so.
import { useCallback, useEffect, useRef, useState } from 'react';
import { createOptimisticItems, syncItems } from '@/lib/optimisticItems';
import { isTempId, listKey, makeTempId, nextOrderIn } from '@/lib/todo';
import { notifyTasksChanged } from '@/hooks/useTaskReminders';

class ApiError extends Error {
  constructor(status, message) {
    super(message || `Request failed (${status})`);
    this.status = status;
  }
}

async function request(url, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(url, {
      method,
      credentials: 'include',
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
  } catch {
    throw new ApiError(0, 'Network error');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.error);
  return data;
}

/** The message key for a failed change. */
function errorKey(err, { limit = false } = {}) {
  if (err.status === 401) return 'todo.errors.signIn';
  if (err.status === 503) return 'todo.errors.unavailable';
  if (err.status === 404) return 'todo.errors.gone';
  if (err.status === 409 && limit) return 'todo.errors.limit';
  return 'todo.errors.save';
}

/** `items` with the temporary `tempId` swapped for the saved `item`. */
const swapTemp = (items, tempId, item) => {
  const rest = items.filter((i) => i._id !== tempId && i._id !== item._id);
  const index = items.findIndex((i) => i._id === tempId);
  // A reload while it was being saved may have dropped the placeholder.
  if (index === -1) return [...rest, item];
  return [...rest.slice(0, index), item, ...rest.slice(index)];
};

const keepTemps = (items) => items.filter((i) => isTempId(i._id));

export default function useTasks() {
  const [tasks, setTasks] = useState([]);
  const [lists, setLists] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [loadError, setLoadError] = useState(null); // HTTP status, 0 = offline
  const [error, setError] = useState(null); // { key, id } of the last failure

  const storeRef = useRef(null);
  if (!storeRef.current) {
    storeRef.current = {
      tasks: createOptimisticItems(),
      lists: createOptimisticItems(),
      orderSaves: new Map(), // list key -> { busy, queued }
      errors: 0,
    };
  }

  const syncTasks = useCallback((ids) => {
    setTasks((prev) => syncItems(prev, ids, storeRef.current.tasks));
  }, []);
  const syncLists = useCallback((ids) => {
    setLists((prev) => syncItems(prev, ids, storeRef.current.lists));
  }, []);

  // A new object each time, so a repeated error is announced again.
  const report = useCallback((key) => {
    storeRef.current.errors += 1;
    setError({ key, id: storeRef.current.errors });
  }, []);
  const fail = useCallback(
    (err, options) => report(errorKey(err, options)),
    [report],
  );

  const load = useCallback(async () => {
    const store = storeRef.current;
    // Replies that land while this load is in flight are newer than it.
    const taskSince = store.tasks.stamp();
    const listSince = store.lists.stamp();
    try {
      const [taskData, listData] = await Promise.all([
        request('/api/tasks'),
        request('/api/tasks/lists'),
      ]);
      store.tasks.reset(taskData.tasks, taskSince);
      store.lists.reset(listData.lists, listSince);
      // Items still being created stay on screen until their save settles.
      setTasks((prev) => [...store.tasks.views(), ...keepTemps(prev)]);
      setLists((prev) => [...store.lists.views(), ...keepTemps(prev)]);
      setLoadError(null);
      setStatus('ready');
    } catch (err) {
      setLoadError(err.status ?? 0);
      // Keep showing what we have if this was a reload.
      setStatus((current) => (current === 'ready' ? current : 'error'));
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const reload = useCallback(() => {
    setStatus((current) => (current === 'error' ? 'loading' : current));
    return load();
  }, [load]);

  const addTask = useCallback(
    async (fields) => {
      const store = storeRef.current.tasks;
      const tempId = makeTempId();
      setTasks((prev) => [
        ...prev,
        {
          title: '',
          notes: '',
          done: false,
          dueDate: null,
          allDay: true,
          reminder: null,
          priority: 0,
          listId: null,
          ...fields,
          _id: tempId,
          order: nextOrderIn(prev, fields.listId),
          pending: true,
        },
      ]);
      try {
        const { task } = await request('/api/tasks', {
          method: 'POST',
          body: fields,
        });
        // A new id has no earlier replies to be ranked against.
        store.confirm(task._id, task, store.stamp());
        setTasks((prev) => swapTemp(prev, tempId, store.view(task._id)));
        notifyTasksChanged();
        return task;
      } catch (err) {
        setTasks((prev) => prev.filter((t) => t._id !== tempId));
        fail(err, { limit: true });
        return null;
      }
    },
    [fail],
  );

  const updateTask = useCallback(
    async (taskId, patch) => {
      const store = storeRef.current.tasks;
      const current = store.view(taskId);
      const moves =
        current &&
        'listId' in patch &&
        listKey(patch.listId) !== listKey(current.listId);
      // Moving to another list puts the task at its end, as the server does.
      const seq = store.begin(
        taskId,
        moves
          ? { ...patch, order: nextOrderIn(store.views(), patch.listId) }
          : patch,
      );
      syncTasks([taskId]);
      try {
        const { task } = await request(`/api/tasks/${taskId}`, {
          method: 'PUT',
          body: patch,
        });
        store.confirm(taskId, task, seq);
        notifyTasksChanged();
      } catch (err) {
        // Not worth an error if the user deleted it meanwhile.
        const expected = err.status === 404 && store.removed(taskId);
        if (err.status === 404) store.forget(taskId);
        if (!expected) fail(err);
      } finally {
        store.end(taskId, seq);
        syncTasks([taskId]);
      }
    },
    [fail, syncTasks],
  );

  const deleteTask = useCallback(
    async (taskId) => {
      const store = storeRef.current.tasks;
      const seq = store.begin(taskId, null);
      syncTasks([taskId]);
      try {
        await request(`/api/tasks/${taskId}`, { method: 'DELETE' });
        store.forget(taskId);
        notifyTasksChanged();
      } catch (err) {
        // Already gone on the server: nothing to put back.
        if (err.status === 404) store.forget(taskId);
        else fail(err);
      } finally {
        store.end(taskId, seq);
        syncTasks([taskId]);
      }
    },
    [fail, syncTasks],
  );

  const endOrderJob = useCallback((job) => {
    const store = storeRef.current.tasks;
    job.ids.forEach((taskId, index) => store.end(taskId, job.seqs[index]));
  }, []);

  // Sends one list's order. Saves of the same list run one after another,
  // and only the newest waiting one is sent, so holding Alt+Down doesn't
  // flood the server or let replies land out of order.
  const runOrderJob = useCallback(
    async (state, job) => {
      const store = storeRef.current.tasks;
      state.busy = true;
      // Ranked from when it is sent, not queued: an edit sent in between is
      // answered with the order from before this one.
      const sent = store.stamp();
      try {
        await request('/api/tasks/order', {
          method: 'PUT',
          body: { listId: job.listId, ids: job.ids },
        });
        job.ids.forEach((taskId, order) =>
          store.confirmOrder(taskId, order, sent),
        );
      } catch (err) {
        if (err.status === 409) {
          // The list gained or lost tasks elsewhere: start again from the
          // server, and drop the waiting save, built on the old list.
          if (state.queued) {
            endOrderJob(state.queued);
            state.queued.resolve();
            state.queued = null;
          }
          endOrderJob(job);
          report('todo.errors.listChanged');
          await load();
        } else {
          fail(err);
        }
      } finally {
        endOrderJob(job);
        syncTasks(job.ids);
        job.resolve();
        const next = state.queued;
        state.queued = null;
        if (next) runOrderJob(state, next);
        else state.busy = false;
      }
    },
    [endOrderJob, fail, load, report, syncTasks],
  );

  /**
   * Saves a list's order. `ids` must be every task stored in that list (see
   * idsForSave). New tasks still being created can't be ordered yet; the
   * app doesn't offer reordering while a list has one.
   * @returns {Promise<void>} settles once this order is saved or replaced
   */
  const saveOrder = useCallback(
    (listId, ids) => {
      if (ids.some(isTempId)) return Promise.resolve();
      const store = storeRef.current.tasks;
      const job = {
        listId: listKey(listId),
        ids,
        seqs: ids.map((taskId, order) => store.begin(taskId, { order })),
      };
      syncTasks(ids);
      const saves = storeRef.current.orderSaves;
      const key = String(job.listId);
      if (!saves.has(key)) saves.set(key, { busy: false, queued: null });
      const state = saves.get(key);
      return new Promise((resolve) => {
        job.resolve = resolve;
        if (!state.busy) {
          runOrderJob(state, job);
          return;
        }
        // Replaced before it was sent: this one covers its positions.
        if (state.queued) {
          endOrderJob(state.queued);
          state.queued.resolve();
        }
        state.queued = job;
      });
    },
    [endOrderJob, runOrderJob, syncTasks],
  );

  const addList = useCallback(
    async (name) => {
      const store = storeRef.current.lists;
      const tempId = makeTempId();
      setLists((prev) => [...prev, { _id: tempId, name, pending: true }]);
      try {
        const { list } = await request('/api/tasks/lists', {
          method: 'POST',
          body: { name },
        });
        store.confirm(list._id, list, store.stamp());
        setLists((prev) => swapTemp(prev, tempId, store.view(list._id)));
        return list;
      } catch (err) {
        setLists((prev) => prev.filter((l) => l._id !== tempId));
        fail(err, { limit: true });
        return null;
      }
    },
    [fail],
  );

  const renameList = useCallback(
    async (listId, name) => {
      const store = storeRef.current.lists;
      const seq = store.begin(listId, { name });
      syncLists([listId]);
      try {
        const { list } = await request(`/api/tasks/lists/${listId}`, {
          method: 'PUT',
          body: { name },
        });
        store.confirm(listId, list, seq);
      } catch (err) {
        if (err.status === 404 && store.removed(listId)) return;
        fail(err);
        // Deleted elsewhere, with its tasks: show what's really there.
        if (err.status === 404) await load();
      } finally {
        store.end(listId, seq);
        syncLists([listId]);
      }
    },
    [fail, load, syncLists],
  );

  const deleteList = useCallback(
    async (listId) => {
      const { tasks: taskStore, lists: listStore } = storeRef.current;
      const taskIds = taskStore
        .views()
        .filter((t) => listKey(t.listId) === listId)
        .map((t) => String(t._id));
      const listSeq = listStore.begin(listId, null);
      const taskSeqs = taskIds.map((taskId) => taskStore.begin(taskId, null));
      syncLists([listId]);
      syncTasks(taskIds);
      const forgetAll = () => {
        listStore.forget(listId);
        taskIds.forEach((taskId) => taskStore.forget(taskId));
      };
      let failed = false;
      try {
        await request(`/api/tasks/lists/${listId}`, { method: 'DELETE' });
        forgetAll();
        notifyTasksChanged();
      } catch (err) {
        if (err.status === 404) {
          forgetAll(); // already gone
        } else {
          fail(err);
          failed = true;
        }
      } finally {
        listStore.end(listId, listSeq);
        taskIds.forEach((taskId, i) => taskStore.end(taskId, taskSeqs[i]));
        syncLists([listId]);
        syncTasks(taskIds);
      }
      // The server removes the tasks before the list, so a failure can leave
      // either state: reload instead of guessing. (After the patches end, so
      // the list comes back in its place, not at the end.)
      if (failed) await load();
    },
    [fail, load, syncLists, syncTasks],
  );

  const clearError = useCallback(() => setError(null), []);

  return {
    status,
    loadError,
    tasks,
    lists,
    error,
    clearError,
    reload,
    addTask,
    updateTask,
    deleteTask,
    saveOrder,
    addList,
    renameList,
    deleteList,
  };
}

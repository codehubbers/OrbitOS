// Task reminders (#92): planned from /api/tasks and shown through the
// notification system while OrbitOS is open, To-Do window or not.
import { act, renderHook } from '@testing-library/react';
import useTaskReminders, {
  CHANGE_DEBOUNCE_MS,
  GRACE_MS,
  HORIZON_MS,
  notifyTasksChanged,
  planTaskReminders,
  taskReminderKey,
  taskReminderMessage,
} from '@/hooks/useTaskReminders';

const MINUTE = 60 * 1000;
const NOW = new Date(2026, 11, 5, 14, 0).getTime();

const timed = (id, dueInMinutes, fields = {}) => ({
  _id: id,
  title: `Task ${id}`,
  done: false,
  allDay: false,
  dueDate: new Date(NOW + dueInMinutes * MINUTE).toISOString(),
  reminder: 0,
  ...fields,
});

const t = (key, vars) => `${key} ${JSON.stringify(vars)}`;

describe('planTaskReminders', () => {
  it('plans reminders that fire before the next refresh', () => {
    const plan = planTaskReminders([timed('a', 3), timed('b', 30)], NOW);
    expect(plan.map((p) => [p.task._id, p.delay])).toEqual([['a', 3 * MINUTE]]);
  });

  it('skips done tasks, tasks without a reminder and ones already shown', () => {
    const fired = new Set([taskReminderKey(timed('c', 1))]);
    const plan = planTaskReminders(
      [
        timed('a', 1, { done: true }),
        timed('b', 1, { reminder: null }),
        timed('c', 1),
      ],
      NOW,
      fired,
    );
    expect(plan).toEqual([]);
  });

  it('still shows a reminder that came due a moment ago, but not an old one', () => {
    const plan = planTaskReminders(
      [timed('recent', -1), timed('old', -(GRACE_MS / MINUTE) - 1)],
      NOW,
    );
    expect(plan.map((p) => [p.task._id, p.delay])).toEqual([['recent', 0]]);
  });

  it('re-arms a reminder when its due time or offset changes', () => {
    expect(taskReminderKey(timed('a', 5))).not.toBe(
      taskReminderKey(timed('a', 6)),
    );
    expect(taskReminderKey(timed('a', 5))).not.toBe(
      taskReminderKey(timed('a', 5, { reminder: 15 })),
    );
  });

  it('never plans further ahead than the horizon', () => {
    const edge = HORIZON_MS / MINUTE;
    const plan = planTaskReminders([timed('a', edge + 1)], NOW);
    expect(plan).toEqual([]);
  });
});

describe('taskReminderMessage', () => {
  it('says a timed task is due now or at its time', () => {
    expect(taskReminderMessage(timed('a', 0), t, 'en')).toBe(
      'todo.reminderNow {"title":"Task a"}',
    );
    expect(
      taskReminderMessage(timed('a', 15, { reminder: 15 }), t, 'en'),
    ).toMatch(/^todo\.reminderTime \{"title":"Task a","time":"02:15 PM"\}$/);
  });

  it('names the day of an all-day task', () => {
    const task = {
      ...timed('a', 0),
      allDay: true,
      dueDate: new Date(2026, 11, 6).toISOString(),
    };
    expect(taskReminderMessage(task, t, 'en')).toBe(
      'todo.reminderDay {"title":"Task a","date":"Sunday, Dec 6"}',
    );
  });
});

describe('useTaskReminders', () => {
  let tasks;

  beforeEach(() => {
    jest.useFakeTimers({ now: NOW });
    tasks = [timed('a', 2)];
    global.fetch = jest.fn(() =>
      Promise.resolve({
        ok: true,
        json: () => Promise.resolve({ tasks }),
      }),
    );
  });

  afterEach(() => {
    jest.useRealTimers();
    delete global.fetch;
  });

  const flush = () => act(async () => {});

  it('notifies once when a reminder comes due', async () => {
    const notify = jest.fn();
    renderHook(() =>
      useTaskReminders({ enabled: true, notify, t, locale: 'en' }),
    );
    await flush();

    expect(global.fetch).toHaveBeenCalledWith('/api/tasks', {
      credentials: 'include',
    });
    await act(async () => {
      jest.advanceTimersByTime(2 * MINUTE);
    });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('todo.reminderNow {"title":"Task a"}');

    // A refresh after it fired doesn't show it again.
    await act(async () => {
      notifyTasksChanged();
      await jest.advanceTimersByTimeAsync(MINUTE);
    });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('drops the reminder when the task is done before it fires', async () => {
    const notify = jest.fn();
    renderHook(() =>
      useTaskReminders({ enabled: true, notify, t, locale: 'en' }),
    );
    await flush();

    tasks = [timed('a', 2, { done: true })];
    await act(async () => {
      notifyTasksChanged();
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3 * MINUTE);
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('re-fetches once for a burst of changes', async () => {
    renderHook(() =>
      useTaskReminders({ enabled: true, notify: jest.fn(), t, locale: 'en' }),
    );
    await flush();
    expect(global.fetch).toHaveBeenCalledTimes(1);

    await act(async () => {
      notifyTasksChanged();
      notifyTasksChanged();
      notifyTasksChanged();
      await jest.advanceTimersByTimeAsync(CHANGE_DEBOUNCE_MS);
    });
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });

  it('ignores a reply that arrives after a newer one', async () => {
    const replies = [];
    global.fetch = jest.fn(
      () =>
        new Promise((resolve) => {
          replies.push((list) =>
            resolve({ ok: true, json: () => Promise.resolve({ tasks: list }) }),
          );
        }),
    );
    const notify = jest.fn();
    renderHook(() =>
      useTaskReminders({ enabled: true, notify, t, locale: 'en' }),
    );
    await flush();
    await act(async () => {
      notifyTasksChanged();
      await jest.advanceTimersByTimeAsync(CHANGE_DEBOUNCE_MS);
    });
    expect(replies).toHaveLength(2);

    // The newer fetch says the task is done; the older one, late, doesn't.
    await act(async () => {
      replies[1]([timed('a', 2, { done: true })]);
    });
    await act(async () => {
      replies[0]([timed('a', 2)]);
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3 * MINUTE);
    });
    expect(notify).not.toHaveBeenCalled();
  });

  it('still uses an older reply when the newer request fails', async () => {
    const replies = [];
    global.fetch = jest.fn(
      () =>
        new Promise((resolve, reject) => {
          replies.push({ resolve, reject });
        }),
    );
    const notify = jest.fn();
    renderHook(() =>
      useTaskReminders({ enabled: true, notify, t, locale: 'en' }),
    );
    await flush();
    await act(async () => {
      notifyTasksChanged();
      await jest.advanceTimersByTimeAsync(CHANGE_DEBOUNCE_MS);
    });

    await act(async () => {
      replies[1].reject(new TypeError('offline'));
    });
    await act(async () => {
      replies[0].resolve({
        ok: true,
        json: () => Promise.resolve({ tasks: [timed('a', 2)] }),
      });
    });
    await act(async () => {
      await jest.advanceTimersByTimeAsync(3 * MINUTE);
    });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it('does nothing while signed out', async () => {
    renderHook(() =>
      useTaskReminders({ enabled: false, notify: jest.fn(), t, locale: 'en' }),
    );
    await flush();
    expect(global.fetch).not.toHaveBeenCalled();
  });

  it('keeps going when the server is unreachable', async () => {
    global.fetch = jest.fn(() => Promise.reject(new TypeError('offline')));
    const notify = jest.fn();
    renderHook(() =>
      useTaskReminders({ enabled: true, notify, t, locale: 'en' }),
    );
    await flush();
    expect(notify).not.toHaveBeenCalled();
  });
});

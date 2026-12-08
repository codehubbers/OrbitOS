// To-Do reminders (#92). Mounted once from the Desktop, like the Calendar's
// reminders in #200, so they fire while OrbitOS is open even when the To-Do
// window is closed. Nothing runs while the tab is closed: there is no push
// or service worker here.
import { useEffect, useRef } from 'react';
import { reminderAt } from '@/lib/todo';

// Lets the To-Do app tell the scheduler that tasks changed.
export const TASKS_CHANGED_EVENT = 'orbitos:tasks-changed';
export const notifyTasksChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(TASKS_CHANGED_EVENT));
  }
};

const MINUTE = 60 * 1000;
// Re-fetch this often, so edits from another tab or device are picked up.
export const REFRESH_MS = 5 * MINUTE;
// Only timers that fire before the next refresh (plus a margin) are set,
// which also keeps every delay far below setTimeout's 24.8-day limit.
export const HORIZON_MS = REFRESH_MS + MINUTE;
// A reminder that came due this recently (e.g. the tab was asleep) still
// fires once instead of being dropped.
export const GRACE_MS = 2 * MINUTE;
// A burst of edits (ticking several tasks off) re-fetches once.
export const CHANGE_DEBOUNCE_MS = 500;

/** Identifies one reminder: changing the due date or offset re-arms it. */
export const taskReminderKey = (task) =>
  `${task._id}:${new Date(task.dueDate).getTime()}:${task.allDay ? 1 : 0}:${task.reminder}`;

/**
 * Pure planner: which reminders should be (re)scheduled now.
 * @param {object[]} tasks
 * @param {number} now - epoch ms
 * @param {Set<string>} fired - keys already shown this session
 * @returns {{ key: string, task: object, delay: number }[]}
 */
export function planTaskReminders(tasks, now, fired = new Set()) {
  const plan = [];
  for (const task of tasks || []) {
    if (!task || task.done) continue;
    const at = reminderAt(task);
    if (!at) continue;
    const delay = at.getTime() - now;
    const key = taskReminderKey(task);
    if (fired.has(key)) continue;
    if (delay < -GRACE_MS || delay > HORIZON_MS) continue;
    plan.push({ key, task, delay: Math.max(0, delay) });
  }
  return plan;
}

/** Notification text; `t` is the i18n translate function. */
export function taskReminderMessage(task, t, locale) {
  const due = new Date(task.dueDate);
  if (task.allDay) {
    const date = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    }).format(due);
    return t('todo.reminderDay', { title: task.title, date });
  }
  if (task.reminder === 0) return t('todo.reminderNow', { title: task.title });
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(due);
  return t('todo.reminderTime', { title: task.title, time });
}

/**
 * Schedules notifications for the signed-in user's upcoming task reminders.
 * @param {object} options
 * @param {string|null} options.userId - the signed-in user's id; null while
 *   signed out. Timers and the fired set are per user, so switching accounts
 *   without a reload never carries one account's reminders into the other.
 * @param {(message: string) => void} options.notify
 * @param {Function} options.t
 * @param {string} options.locale
 */
export default function useTaskReminders({ userId, notify, t, locale }) {
  // Kept in a ref so a language switch doesn't tear down the timers.
  const latestRef = useRef({ notify, t, locale });
  useEffect(() => {
    latestRef.current = { notify, t, locale };
  });

  useEffect(() => {
    if (!userId) return undefined;
    // Per user session, so a re-fetch never fires the same reminder twice.
    const fired = new Set();
    const timers = new Map();
    let cancelled = false;
    let requested = 0;
    let applied = 0;
    let debounce = null;

    const clearTimers = () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };

    const show = (key, task) => {
      timers.delete(key);
      if (fired.has(key)) return;
      fired.add(key);
      const { notify: send, t: translate, locale: lang } = latestRef.current;
      send?.(taskReminderMessage(task, translate, lang));
    };

    const refresh = async () => {
      requested += 1;
      const requestId = requested;
      let tasks;
      try {
        const res = await fetch('/api/tasks', { credentials: 'include' });
        if (!res.ok) return;
        ({ tasks } = await res.json());
      } catch {
        return; // offline: try again at the next refresh
      }
      // A newer reply was already used. (If the newer request failed
      // instead, this older one is still better than nothing.)
      if (cancelled || requestId < applied) return;
      applied = requestId;

      clearTimers();
      planTaskReminders(tasks, Date.now(), fired).forEach(
        ({ key, task, delay }) => {
          timers.set(
            key,
            setTimeout(() => show(key, task), delay),
          );
        },
      );
    };

    const onChanged = () => {
      clearTimeout(debounce);
      debounce = setTimeout(refresh, CHANGE_DEBOUNCE_MS);
    };

    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    window.addEventListener(TASKS_CHANGED_EVENT, onChanged);
    return () => {
      cancelled = true;
      clearInterval(interval);
      clearTimeout(debounce);
      window.removeEventListener(TASKS_CHANGED_EVENT, onChanged);
      clearTimers();
    };
  }, [userId]);
}

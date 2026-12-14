// Client-side helpers for the To-Do app (#92): which tasks each view shows,
// due-date status, reminder times and saving a list's order. They work on
// the task objects /api/tasks returns, and read dates in the viewer's local
// time zone. All-day tasks are stored at local midnight of their due day.

export const VIEW_INBOX = 'inbox';
export const VIEW_TODAY = 'today';

// All-day tasks have no time of their own, so their reminders count back
// from this hour on the due day. Counting back from midnight would wake
// people up, or fire while nobody has OrbitOS open.
export const ALL_DAY_REMINDER_HOUR = 9;

// Reminder choices, in minutes before the due time. null is "no reminder".
export const REMINDER_CHOICES = [null, 0, 15, 60, 24 * 60];
// All-day tasks offer whole days only: "15 minutes before 9:00" would read oddly.
export const ALL_DAY_REMINDER_CHOICES = [null, 0, 24 * 60];

const TEMP_PREFIX = 'tmp-';
let tempCounter = 0;

/** An id for a task or list that the server hasn't saved yet. */
export const makeTempId = () => {
  tempCounter += 1;
  return `${TEMP_PREFIX}${Date.now().toString(36)}-${tempCounter}`;
};
export const isTempId = (id) => String(id).startsWith(TEMP_PREFIX);

/** A list id as a comparable value: a string, or null for the Inbox. */
export const listKey = (id) =>
  id === null || id === undefined ? null : String(id);

const startOfDay = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());
// Calendar arithmetic, not milliseconds, so it stays right across DST.
const addDays = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** Sorts tasks by their saved position in a list. */
export function byOrder(a, b) {
  return (
    (a.order ?? 0) - (b.order ?? 0) ||
    String(a.createdAt ?? '').localeCompare(String(b.createdAt ?? '')) ||
    String(a._id).localeCompare(String(b._id))
  );
}

const dueTime = (task) =>
  task.dueDate ? new Date(task.dueDate).getTime() : Infinity;
const byDue = (a, b) => dueTime(a) - dueTime(b) || byOrder(a, b);

/**
 * The list a task shows in: its own, or the Inbox (null) when it has none or
 * its list no longer exists, so a task is never lost from view.
 * @param {object} task
 * @param {Set<string>} listIds - ids of the user's lists
 * @returns {string|null}
 */
export function homeListId(task, listIds) {
  const key = listKey(task.listId);
  return key !== null && listIds.has(key) ? key : null;
}

const dueBefore = (task, date) =>
  Boolean(task.dueDate) && new Date(task.dueDate) < date;

/**
 * The tasks a view shows, split into active and done. Lists and the Inbox
 * are in their saved order; Today is by due time, across all lists, and
 * holds open tasks due today or earlier plus the done ones due today.
 * (Done tasks from earlier days stay in their list's Completed section.)
 * @param {object[]} tasks
 * @param {string} view - VIEW_INBOX, VIEW_TODAY or a list id
 * @param {object[]} lists
 * @param {Date} now
 * @returns {{ active: object[], done: object[] }}
 */
export function tasksInView(tasks, view, lists, now) {
  if (view === VIEW_TODAY) {
    const today = startOfDay(now);
    const tomorrow = addDays(today, 1);
    const sorted = tasks.filter((t) => dueBefore(t, tomorrow)).sort(byDue);
    return {
      active: sorted.filter((t) => !t.done),
      done: sorted.filter((t) => t.done && !dueBefore(t, today)),
    };
  }
  const listIds = new Set(lists.map((l) => String(l._id)));
  const key = view === VIEW_INBOX ? null : String(view);
  const sorted = tasks
    .filter((t) => homeListId(t, listIds) === key)
    .sort(byOrder);
  return {
    active: sorted.filter((t) => !t.done),
    done: sorted.filter((t) => t.done),
  };
}

/**
 * Number of open tasks in each view, keyed by VIEW_INBOX, VIEW_TODAY and
 * list id.
 * @returns {Record<string, number>}
 */
export function viewCounts(tasks, lists, now) {
  const listIds = new Set(lists.map((l) => String(l._id)));
  const tomorrow = addDays(startOfDay(now), 1);
  const counts = { [VIEW_INBOX]: 0, [VIEW_TODAY]: 0 };
  lists.forEach((l) => {
    counts[String(l._id)] = 0;
  });
  tasks
    .filter((t) => !t.done)
    .forEach((t) => {
      const home = homeListId(t, listIds) ?? VIEW_INBOX;
      counts[home] += 1;
      if (dueBefore(t, tomorrow)) counts[VIEW_TODAY] += 1;
    });
  return counts;
}

/**
 * How a task's due date relates to now. All-day tasks go by date; timed ones
 * are overdue once their time has passed.
 * @returns {'overdue'|'today'|'tomorrow'|'later'|null}
 */
export function dueStatus(task, now) {
  if (!task.dueDate) return null;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return null;
  const today = startOfDay(now);
  if (task.allDay ? due < today : due < now) return 'overdue';
  if (due < addDays(today, 1)) return 'today';
  if (due < addDays(today, 2)) return 'tomorrow';
  return 'later';
}

/**
 * When a task's reminder goes off, or null if it has none. All-day tasks
 * count back from ALL_DAY_REMINDER_HOUR on the due day.
 * @returns {Date|null}
 */
export function reminderAt(task) {
  if (task.reminder === null || task.reminder === undefined) return null;
  if (!task.dueDate) return null;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return null;
  if (task.allDay) {
    // Negative minutes roll back over wall-clock days, so "1 day before"
    // stays at the same hour across a DST change.
    return new Date(
      due.getFullYear(),
      due.getMonth(),
      due.getDate(),
      ALL_DAY_REMINDER_HOUR,
      -task.reminder,
    );
  }
  return new Date(due.getTime() - task.reminder * 60 * 1000);
}

/** The order that puts a new task after the last one in its list. */
export function nextOrderIn(tasks, listId) {
  const key = listKey(listId);
  return tasks
    .filter((t) => listKey(t.listId) === key)
    .reduce((max, t) => Math.max(max, (t.order ?? 0) + 1), 0);
}

/**
 * The ids to send to PUT /api/tasks/order after the active tasks of a list
 * were rearranged: every task stored in that list, the active ones in their
 * new order first, then the rest (done ones) in their saved order. Ids that
 * aren't stored in that list are left out.
 * @param {object[]} tasks
 * @param {string|null} listId
 * @param {string[]} activeIds - the active tasks in their new order
 * @returns {string[]}
 */
export function idsForSave(tasks, listId, activeIds) {
  const key = listKey(listId);
  const inList = tasks.filter((t) => listKey(t.listId) === key);
  const members = new Set(inList.map((t) => String(t._id)));
  const active = activeIds.filter((id) => members.has(id));
  const placed = new Set(active);
  const rest = [...inList]
    .sort(byOrder)
    .map((t) => String(t._id))
    .filter((id) => !placed.has(id));
  return [...active, ...rest];
}

/** Gives the tasks in `ids` their index as order, as the server does. */
export function applyOrder(tasks, ids) {
  const position = new Map(ids.map((id, index) => [id, index]));
  return tasks.map((t) =>
    position.has(String(t._id))
      ? { ...t, order: position.get(String(t._id)) }
      : t,
  );
}

/**
 * `ids` with `id` moved `delta` places, or null if it can't move that far.
 * @returns {string[]|null}
 */
export function moveId(ids, id, delta) {
  const from = ids.indexOf(id);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= ids.length) return null;
  const next = ids.filter((other) => other !== id);
  next.splice(to, 0, id);
  return next;
}

const pad = (n) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` in local time, for <input type="date">. */
export const toDateInput = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** `HH:mm` in local time, for <input type="time">. */
export const toTimeInput = (date) =>
  `${pad(date.getHours())}:${pad(date.getMinutes())}`;

/**
 * The due date for a date input and an optional time input, read as local
 * time. A date alone is an all-day task at local midnight.
 * @returns {{ dueDate: string|null, allDay: boolean }}
 */
export function dueFromInputs(dateValue, timeValue) {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue || '');
  if (!dateMatch) return { dueDate: null, allDay: true };
  const [, y, m, d] = dateMatch.map(Number);
  const timeMatch = /^(\d{2}):(\d{2})$/.exec(timeValue || '');
  const [hours, minutes] = timeMatch
    ? [Number(timeMatch[1]), Number(timeMatch[2])]
    : [0, 0];
  const date = new Date(y, m - 1, d, hours, minutes);
  // new Date rolls 2026-13-40 over into 2027 and reads year 0050 as 1950;
  // treat both as invalid.
  if (
    date.getFullYear() !== y ||
    date.getMonth() !== m - 1 ||
    date.getDate() !== d
  ) {
    return { dueDate: null, allDay: true };
  }
  return { dueDate: date.toISOString(), allDay: !timeMatch };
}

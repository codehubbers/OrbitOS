// Pure helpers behind the To-Do app (#92): what each view shows, due-date
// status, reminder times and saving a list's order.
import {
  ALL_DAY_REMINDER_HOUR,
  VIEW_INBOX,
  VIEW_TODAY,
  applyOrder,
  dueFromInputs,
  dueStatus,
  idsForSave,
  isTempId,
  makeTempId,
  moveId,
  nextOrderIn,
  reminderAt,
  tasksInView,
  toDateInput,
  toTimeInput,
  viewCounts,
} from '@/lib/todo';

const NOW = new Date(2026, 11, 5, 14, 30); // Sat 5 Dec 2026, 14:30 local
const day = (d, h = 0, m = 0) => new Date(2026, 11, d, h, m).toISOString();

const task = (id, fields = {}) => ({
  _id: id,
  title: id,
  done: false,
  listId: null,
  dueDate: null,
  allDay: true,
  reminder: null,
  priority: 0,
  order: 0,
  ...fields,
});

const lists = [{ _id: 'work', name: 'Work' }];

describe('tasksInView', () => {
  const tasks = [
    task('b', { order: 1 }),
    task('a', { order: 0 }),
    task('orphan', { listId: 'gone', order: 2 }),
    task('w1', { listId: 'work', order: 1 }),
    task('w0', { listId: 'work', order: 0, done: true }),
  ];

  it('shows Inbox tasks in order, with tasks of unknown lists kept there', () => {
    const { active, done } = tasksInView(tasks, VIEW_INBOX, lists, NOW);
    expect(active.map((t) => t._id)).toEqual(['a', 'b', 'orphan']);
    expect(done).toEqual([]);
  });

  it('splits a list into active and done tasks', () => {
    const { active, done } = tasksInView(tasks, 'work', lists, NOW);
    expect(active.map((t) => t._id)).toEqual(['w1']);
    expect(done.map((t) => t._id)).toEqual(['w0']);
  });

  it('shows overdue and due-today tasks from every list in Today, by due time', () => {
    const today = [
      task('later', { dueDate: day(9) }),
      task('timed', { dueDate: day(5, 16), allDay: false, listId: 'work' }),
      task('allDay', { dueDate: day(5) }),
      task('overdue', { dueDate: day(3) }),
      task('doneOld', { dueDate: day(3), done: true }),
      task('doneToday', { dueDate: day(5), done: true }),
      task('none'),
    ];
    const { active, done } = tasksInView(today, VIEW_TODAY, lists, NOW);
    expect(active.map((t) => t._id)).toEqual(['overdue', 'allDay', 'timed']);
    // Done tasks from earlier days don't pile up in Today.
    expect(done.map((t) => t._id)).toEqual(['doneToday']);
  });
});

it('counts active tasks per view', () => {
  const tasks = [
    task('a'),
    task('b', { done: true }),
    task('c', { listId: 'work', dueDate: day(5) }),
    task('d', { listId: 'work' }),
  ];
  expect(viewCounts(tasks, lists, NOW)).toEqual({
    [VIEW_INBOX]: 1,
    [VIEW_TODAY]: 1,
    work: 2,
  });
});

describe('dueStatus', () => {
  it.each([
    ['no due date', {}, null],
    ['an all-day task from yesterday', { dueDate: day(4) }, 'overdue'],
    ['an all-day task for today', { dueDate: day(5) }, 'today'],
    ['an all-day task for tomorrow', { dueDate: day(6) }, 'tomorrow'],
    ['an all-day task next week', { dueDate: day(12) }, 'later'],
    [
      'a timed task earlier today',
      { dueDate: day(5, 9), allDay: false },
      'overdue',
    ],
    [
      'a timed task later today',
      { dueDate: day(5, 18), allDay: false },
      'today',
    ],
  ])('%s', (_label, fields, expected) => {
    expect(dueStatus(task('t', fields), NOW)).toBe(expected);
  });
});

describe('reminderAt', () => {
  it('is null without a reminder or a due date', () => {
    expect(reminderAt(task('t', { dueDate: day(6) }))).toBeNull();
    expect(reminderAt(task('t', { reminder: 15 }))).toBeNull();
  });

  it('counts back from the due time of a timed task', () => {
    const t = task('t', { dueDate: day(6, 10), allDay: false, reminder: 15 });
    expect(reminderAt(t)).toEqual(new Date(2026, 11, 6, 9, 45));
  });

  it('counts back from the morning of the due day for an all-day task', () => {
    const onTheDay = task('t', { dueDate: day(6), reminder: 0 });
    const dayBefore = task('t', { dueDate: day(6), reminder: 24 * 60 });
    expect(reminderAt(onTheDay)).toEqual(
      new Date(2026, 11, 6, ALL_DAY_REMINDER_HOUR),
    );
    expect(reminderAt(dayBefore)).toEqual(
      new Date(2026, 11, 5, ALL_DAY_REMINDER_HOUR),
    );
  });
});

describe('order helpers', () => {
  const tasks = [
    task('a', { order: 0 }),
    task('b', { order: 1, done: true }),
    task('c', { order: 2 }),
    task('w', { listId: 'work', order: 5 }),
  ];

  it('puts a new task after the last one in its list', () => {
    expect(nextOrderIn(tasks, null)).toBe(3);
    expect(nextOrderIn(tasks, 'work')).toBe(6);
    expect(nextOrderIn(tasks, 'empty')).toBe(0);
  });

  it('saves every task of the list: the rearranged active ones, then the rest', () => {
    expect(idsForSave(tasks, null, ['c', 'a'])).toEqual(['c', 'a', 'b']);
  });

  it('leaves out ids that are not in that list', () => {
    // An orphaned task shows in Inbox but is not stored in it.
    expect(idsForSave(tasks, null, ['w', 'c', 'a'])).toEqual(['c', 'a', 'b']);
  });

  it('applies a saved order without touching other tasks', () => {
    const next = applyOrder(tasks, ['c', 'a', 'b']);
    expect(next.map((t) => [t._id, t.order])).toEqual([
      ['a', 1],
      ['b', 2],
      ['c', 0],
      ['w', 5],
    ]);
    expect(next[3]).toBe(tasks[3]);
    expect(tasks[0].order).toBe(0);
  });

  it('moves an id up or down, and stays put at either end', () => {
    expect(moveId(['a', 'b', 'c'], 'b', -1)).toEqual(['b', 'a', 'c']);
    expect(moveId(['a', 'b', 'c'], 'b', 1)).toEqual(['a', 'c', 'b']);
    expect(moveId(['a', 'b', 'c'], 'a', -1)).toBeNull();
    expect(moveId(['a', 'b', 'c'], 'c', 1)).toBeNull();
  });
});

describe('date inputs', () => {
  it('reads a date alone as an all-day due date at local midnight', () => {
    expect(dueFromInputs('2026-12-24', '')).toEqual({
      dueDate: new Date(2026, 11, 24).toISOString(),
      allDay: true,
    });
  });

  it('reads a date and a time as a timed due date', () => {
    expect(dueFromInputs('2026-12-24', '18:30')).toEqual({
      dueDate: new Date(2026, 11, 24, 18, 30).toISOString(),
      allDay: false,
    });
  });

  it('clears the due date when the date is empty or invalid', () => {
    expect(dueFromInputs('', '10:00')).toEqual({ dueDate: null, allDay: true });
    expect(dueFromInputs('2026-13-40', '')).toEqual({
      dueDate: null,
      allDay: true,
    });
    // new Date() would read a two-digit year as 19xx.
    expect(dueFromInputs('0050-01-01', '')).toEqual({
      dueDate: null,
      allDay: true,
    });
  });

  it('formats local values for the inputs', () => {
    const date = new Date(2026, 0, 2, 7, 5);
    expect(toDateInput(date)).toBe('2026-01-02');
    expect(toTimeInput(date)).toBe('07:05');
  });
});

it('makes temporary ids that never look like server ids', () => {
  const a = makeTempId();
  const b = makeTempId();
  expect(a).not.toBe(b);
  expect(isTempId(a)).toBe(true);
  expect(isTempId('507f1f77bcf86cd799439011')).toBe(false);
});

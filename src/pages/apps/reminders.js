import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';
import {
  REMINDERS_UPDATED_EVENT,
  createReminder,
  filterReminders,
  formatDueLabel,
  isOverdue,
  isToday,
  loadReminders,
  nextDueDate,
  saveReminders,
} from '@/lib/reminders';

const PRIORITY_STYLES = {
  high: 'bg-red-500/20 text-red-500',
  medium: 'bg-amber-500/20 text-amber-500',
  low: 'bg-blue-500/20 text-blue-500',
};

export default function RemindersApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [reminders, setReminders] = useState([]);
  const [view, setView] = useState('all');
  const [query, setQuery] = useState('');

  // Form state
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [priority, setPriority] = useState('medium');
  const [repeat, setRepeat] = useState('none');

  useEffect(() => {
    const sync = () => setReminders(loadReminders());
    sync();
    window.addEventListener(REMINDERS_UPDATED_EVENT, sync);
    return () => window.removeEventListener(REMINDERS_UPDATED_EVENT, sync);
  }, []);

  const persist = (next) => {
    setReminders(next);
    saveReminders(next);
  };

  const handleAdd = (e) => {
    e.preventDefault();
    const reminder = createReminder({
      title,
      notes,
      dueAt: dueAt || null,
      priority,
      repeat,
    });
    if (!reminder) return;
    persist([reminder, ...reminders]);
    setTitle('');
    setNotes('');
    setDueAt('');
    setPriority('medium');
    setRepeat('none');
  };

  const handleToggleDone = (id) => {
    const next = reminders.map((r) => {
      if (r.id !== id) return r;
      if (!r.done && r.repeat !== 'none' && r.dueAt) {
        return {
          ...r,
          dueAt: nextDueDate(r.dueAt, r.repeat),
          notified: false,
        };
      }
      return { ...r, done: !r.done };
    });
    persist(next);
  };

  const handleSnooze = (id, minutes) => {
    const next = reminders.map((r) => {
      if (r.id !== id) return r;
      const base = r.dueAt
        ? Math.max(Date.now(), new Date(r.dueAt).getTime())
        : Date.now();
      return {
        ...r,
        dueAt: new Date(base + minutes * 60 * 1000).toISOString(),
        notified: false,
        done: false,
      };
    });
    persist(next);
  };

  const handleDelete = (id) => {
    persist(reminders.filter((r) => r.id !== id));
  };

  const counts = useMemo(
    () => ({
      today: reminders.filter((r) => !r.done && isToday(r.dueAt)).length,
      scheduled: reminders.filter((r) => !r.done && Boolean(r.dueAt)).length,
      all: reminders.filter((r) => !r.done).length,
      completed: reminders.filter((r) => r.done).length,
    }),
    [reminders],
  );

  const visible = useMemo(
    () => filterReminders(reminders, view, query),
    [reminders, view, query],
  );

  return (
    <div
      className={`flex h-full overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      {/* Sidebar */}
      <aside
        aria-label="Reminder views"
        className={`flex w-44 shrink-0 flex-col gap-1 border-r p-3 ${theme.window?.border || ''}`}
      >
        {[
          { id: 'today', label: 'Today' },
          { id: 'scheduled', label: 'Scheduled' },
          { id: 'all', label: 'All' },
          { id: 'completed', label: 'Completed' },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={view === item.id}
            onClick={() => setView(item.id)}
            className={`flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              view === item.id
                ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                : appTheme.button_subtle_hover
            }`}
          >
            <span>{item.label}</span>
            <span className="text-xs opacity-75">{counts[item.id]}</span>
          </button>
        ))}
      </aside>

      {/* Main Panel */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Search Header */}
        <div
          className={`flex items-center justify-between gap-3 border-b px-4 py-2 ${appTheme.toolbar}`}
        >
          <h1 className="text-sm font-semibold capitalize">{view}</h1>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search reminders..."
            aria-label="Search reminders"
            className={`w-48 rounded-lg border px-3 py-1 text-sm ${appTheme.input}`}
          />
        </div>

        {/* Add Reminder Form */}
        <form
          onSubmit={handleAdd}
          className={`flex flex-col gap-2 border-b p-4 ${theme.window?.border || ''}`}
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="New reminder..."
              aria-label="Reminder title"
              className={`flex-1 rounded-lg border px-3 py-2 text-sm ${appTheme.input}`}
            />
            <button
              type="submit"
              disabled={!title.trim()}
              className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-40 ${appTheme.button}`}
            >
              Add
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Notes (optional)"
              aria-label="Reminder notes"
              className={`min-w-[140px] flex-1 rounded border px-2 py-1 ${appTheme.input}`}
            />
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(e) => setDueAt(e.target.value)}
              aria-label="Due date and time"
              className={`rounded border px-2 py-1 ${appTheme.input}`}
            />
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              aria-label="Priority"
              className={`rounded border px-2 py-1 ${appTheme.input}`}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
            </select>
            <select
              value={repeat}
              onChange={(e) => setRepeat(e.target.value)}
              aria-label="Repeat"
              className={`rounded border px-2 py-1 ${appTheme.input}`}
            >
              <option value="none">No repeat</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
            </select>
          </div>
        </form>

        {/* Reminders List */}
        <div className="flex-1 overflow-y-auto p-4">
          {visible.length === 0 ? (
            <p className={`py-8 text-center text-sm ${appTheme.text_subtle}`}>
              No reminders in this view.
            </p>
          ) : (
            <ul className="space-y-2">
              {visible.map((reminder) => {
                const overdue = isOverdue(reminder);
                return (
                  <li
                    key={reminder.id}
                    className={`flex flex-col gap-2 rounded-xl border p-3 ${appTheme.table}`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={Boolean(reminder.done)}
                        onChange={() => handleToggleDone(reminder.id)}
                        aria-label={`Mark ${reminder.title} as ${reminder.done ? 'incomplete' : 'complete'}`}
                        className="mt-1 h-4 w-4 cursor-pointer"
                      />
                      <div className="min-w-0 flex-1">
                        <div
                          className={`text-sm font-medium ${reminder.done ? 'line-through opacity-60' : ''}`}
                        >
                          {reminder.title}
                        </div>
                        {reminder.notes && (
                          <div className={`text-xs ${appTheme.text_subtle}`}>
                            {reminder.notes}
                          </div>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
                          <span
                            className={`rounded-full px-2 py-0.5 font-medium capitalize ${PRIORITY_STYLES[reminder.priority] || PRIORITY_STYLES.medium}`}
                          >
                            {reminder.priority}
                          </span>
                          {reminder.dueAt && (
                            <span
                              className={
                                overdue
                                  ? 'font-medium text-red-500'
                                  : appTheme.text_subtle
                              }
                            >
                              {overdue ? 'Overdue · ' : ''}
                              {formatDueLabel(reminder.dueAt)}
                            </span>
                          )}
                          {reminder.repeat !== 'none' && (
                            <span
                              className={`rounded-full px-2 py-0.5 ${appTheme.badge}`}
                            >
                              {reminder.repeat}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {!reminder.done && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleSnooze(reminder.id, 10)}
                              className={`rounded px-2 py-1 text-xs ${appTheme.button_subtle_hover}`}
                              aria-label={`Snooze ${reminder.title} by 10 minutes`}
                            >
                              +10m
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSnooze(reminder.id, 60)}
                              className={`rounded px-2 py-1 text-xs ${appTheme.button_subtle_hover}`}
                              aria-label={`Snooze ${reminder.title} by 1 hour`}
                            >
                              +1h
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDelete(reminder.id)}
                          className={`rounded px-2 py-1 text-xs text-red-500 ${appTheme.button_subtle_hover}`}
                          aria-label={`Delete ${reminder.title}`}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

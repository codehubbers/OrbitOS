// Shared helpers and local persistence for the Reminders app.

export const REMINDERS_STORAGE_KEY = 'orbitos_reminders';
export const REMINDERS_UPDATED_EVENT = 'orbitos-reminders-updated';

export const PRIORITIES = ['high', 'medium', 'low'];
export const REPEATS = ['none', 'daily', 'weekly'];

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 };

export function createReminder({
  title,
  notes = '',
  dueAt = null,
  priority = 'medium',
  repeat = 'none',
}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) return null;
  return {
    id: `rem_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    title: cleanTitle,
    notes: String(notes || '').trim(),
    dueAt: dueAt ? new Date(dueAt).toISOString() : null,
    priority: PRIORITIES.includes(priority) ? priority : 'medium',
    repeat: REPEATS.includes(repeat) ? repeat : 'none',
    done: false,
    notified: false,
    createdAt: new Date().toISOString(),
  };
}

export function loadReminders() {
  try {
    const raw = window.localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveReminders(reminders) {
  try {
    window.localStorage.setItem(
      REMINDERS_STORAGE_KEY,
      JSON.stringify(reminders),
    );
    window.dispatchEvent(new CustomEvent(REMINDERS_UPDATED_EVENT));
  } catch {
    /* ignore blocked storage */
  }
}

export function nextDueDate(dueAt, repeat) {
  if (!dueAt || repeat === 'none') return dueAt;
  const date = new Date(dueAt);
  if (Number.isNaN(date.getTime())) return dueAt;
  if (repeat === 'daily') date.setDate(date.getDate() + 1);
  if (repeat === 'weekly') date.setDate(date.getDate() + 7);
  return date.toISOString();
}

export function isToday(iso, now = new Date()) {
  if (!iso) return false;
  const date = new Date(iso);
  return (
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate()
  );
}

export function isOverdue(reminder, now = new Date()) {
  if (!reminder || reminder.done || !reminder.dueAt) return false;
  return new Date(reminder.dueAt).getTime() < now.getTime();
}

export function filterReminders(reminders, view, query = '', now = new Date()) {
  const q = query.trim().toLowerCase();
  return reminders
    .filter((r) => {
      if (view === 'today') return !r.done && isToday(r.dueAt, now);
      if (view === 'scheduled') return !r.done && Boolean(r.dueAt);
      if (view === 'completed') return Boolean(r.done);
      return !r.done;
    })
    .filter((r) => {
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      if (a.dueAt && b.dueAt) {
        const diff = new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
        if (diff !== 0) return diff;
      } else if (a.dueAt && !b.dueAt) {
        return -1;
      } else if (!a.dueAt && b.dueAt) {
        return 1;
      }
      return (
        (PRIORITY_RANK[a.priority] ?? 1) - (PRIORITY_RANK[b.priority] ?? 1)
      );
    });
}

export function formatDueLabel(iso) {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getDueUnnotifiedReminders(reminders, now = new Date()) {
  const nowMs = now.getTime();
  return reminders.filter(
    (r) =>
      !r.done && !r.notified && r.dueAt && new Date(r.dueAt).getTime() <= nowMs,
  );
}

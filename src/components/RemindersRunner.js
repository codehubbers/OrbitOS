import { useEffect } from 'react';
import { useNotification } from '@/system/services/NotificationRegistry';
import {
  REMINDERS_UPDATED_EVENT,
  getDueUnnotifiedReminders,
  loadReminders,
  saveReminders,
} from '@/lib/reminders';

// Fires due reminder notifications even when the Reminders window is closed.
export default function RemindersRunner() {
  const notification = useNotification?.();

  useEffect(() => {
    const check = () => {
      const reminders = loadReminders();
      const due = getDueUnnotifiedReminders(reminders);
      if (due.length === 0) return;

      const dueIds = new Set(due.map((r) => r.id));
      due.forEach((reminder) => {
        notification?.showNotification?.(
          reminder.notes
            ? `Reminder: ${reminder.title} — ${reminder.notes}`
            : `Reminder: ${reminder.title}`,
          'info',
          8000,
        );
      });

      const updated = reminders.map((r) =>
        dueIds.has(r.id) ? { ...r, notified: true } : r,
      );
      saveReminders(updated);
    };

    check();
    const interval = setInterval(check, 30000);
    window.addEventListener(REMINDERS_UPDATED_EVENT, check);
    return () => {
      clearInterval(interval);
      window.removeEventListener(REMINDERS_UPDATED_EVENT, check);
    };
  }, [notification]);

  return null;
}

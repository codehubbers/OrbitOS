import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useNotification } from '@/system/services/NotificationRegistry';
import useTaskReminders from '@/hooks/useTaskReminders';

// Reminders stay up longer than the default 5 s toast.
const REMINDER_TOAST_MS = 15000;

/**
 * Renders nothing: shows To-Do reminders (#92) for the signed-in user while
 * the desktop is open, whether or not the To-Do window is.
 */
export default function TaskReminders() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { showNotification } = useNotification();

  useTaskReminders({
    userId: user?.id ? String(user.id) : null,
    notify: (message) =>
      showNotification(message, 'info', REMINDER_TOAST_MS, { appId: 'todo' }),
    t,
    locale,
  });

  return null;
}

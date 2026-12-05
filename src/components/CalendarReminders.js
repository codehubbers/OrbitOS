import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useNotification } from '@/system/services/NotificationRegistry';
import useEventReminders from '@/hooks/useEventReminders';

/**
 * Renders nothing: schedules calendar reminder notifications (#87) for the
 * signed-in user while the desktop is open, whether or not the Calendar
 * window is.
 */
export default function CalendarReminders() {
  const { user } = useAuth();
  const { t, locale } = useI18n();
  const { showNotification } = useNotification();

  useEventReminders({
    userId: user?.id ? String(user.id) : null,
    // Reminders stay up longer than the default 5 s toast.
    notify: (message) => showNotification(message, 'info', 15000),
    t,
    locale,
  });

  return null;
}

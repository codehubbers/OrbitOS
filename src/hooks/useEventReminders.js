// Calendar reminders (#87). Mounted once from the Desktop, so reminders fire
// while OrbitOS is open even when the Calendar window is closed. Nothing
// runs while the tab is closed: there is no push/service worker here.
import { useEffect, useRef } from 'react';
import { REMINDER_MAX_MINUTES } from '@/lib/calendarEvents';

// Let the Calendar app tell the scheduler that events changed.
export const EVENTS_CHANGED_EVENT = 'orbitos:calendar-events-changed';
export const notifyEventsChanged = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EVENTS_CHANGED_EVENT));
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

/** Key that identifies one reminder: changing the time or offset re-arms it. */
export const reminderKey = (event) =>
  `${event._id}:${new Date(event.start).getTime()}:${event.reminder}`;

/**
 * Pure planner: which reminders should be (re)scheduled now.
 * @returns {{ key: string, event: object, delay: number }[]}
 */
export function planReminders(events, now, fired = new Set()) {
  const plan = [];
  for (const event of events || []) {
    if (event?.reminder === null || event?.reminder === undefined) continue;
    const start = new Date(event.start).getTime();
    if (Number.isNaN(start)) continue;
    const fireAt = start - event.reminder * MINUTE;
    const delay = fireAt - now;
    const key = reminderKey(event);
    if (fired.has(key)) continue;
    if (delay < -GRACE_MS || delay > HORIZON_MS) continue;
    plan.push({ key, event, delay: Math.max(0, delay) });
  }
  return plan;
}

/** Notification text; `t` is the i18n translate function. */
export function reminderMessage(event, t, locale) {
  const minutes = event.reminder;
  if (event.allDay) {
    return t('calendar.reminderAllDay', { title: event.title });
  }
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(event.start));
  return minutes === 0
    ? t('calendar.reminderNow', { title: event.title, time })
    : t('calendar.reminderSoon', { title: event.title, minutes, time });
}

/**
 * Schedules notifications for the signed-in user's upcoming events.
 * @param {object} options
 * @param {string|null} options.userId - the signed-in user's id; null while
 *   signed out. Timers and the fired set are per user, so switching accounts
 *   without a reload never carries one account's reminders into the other.
 * @param {(message: string) => void} options.notify
 * @param {Function} options.t
 * @param {string} options.locale
 */
export default function useEventReminders({ userId, notify, t, locale }) {
  // Kept in refs so a language switch doesn't tear down the timers.
  const notifyRef = useRef(notify);
  const textRef = useRef({ t, locale });
  notifyRef.current = notify;
  textRef.current = { t, locale };

  useEffect(() => {
    if (!userId) return undefined;
    // Per user session, so a re-fetch never fires the same reminder twice.
    const fired = new Set();
    const timers = new Map();
    let cancelled = false;
    let requested = 0;
    let applied = 0;

    const clearTimers = () => {
      timers.forEach((timer) => clearTimeout(timer));
      timers.clear();
    };

    const refresh = async () => {
      requested += 1;
      const requestId = requested;
      const now = Date.now();
      // An event can start up to REMINDER_MAX_MINUTES after its reminder.
      const from = new Date(now - GRACE_MS);
      const to = new Date(now + HORIZON_MS + REMINDER_MAX_MINUTES * MINUTE);
      let events;
      try {
        const res = await fetch(
          `/api/events?from=${encodeURIComponent(from.toISOString())}&to=${encodeURIComponent(to.toISOString())}`,
          { credentials: 'include' },
        );
        if (!res.ok) return;
        ({ events } = await res.json());
      } catch {
        return; // offline: try again at the next refresh
      }
      // A newer reply was already used: this one is out of date.
      if (cancelled || requestId < applied) return;
      applied = requestId;

      clearTimers();
      for (const { key, event, delay } of planReminders(
        events,
        Date.now(),
        fired,
      )) {
        timers.set(
          key,
          setTimeout(() => {
            timers.delete(key);
            if (fired.has(key)) return;
            fired.add(key);
            const { t: translate, locale: lang } = textRef.current;
            notifyRef.current?.(reminderMessage(event, translate, lang));
          }, delay),
        );
      }
    };

    refresh();
    const interval = setInterval(refresh, REFRESH_MS);
    window.addEventListener(EVENTS_CHANGED_EVENT, refresh);
    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener(EVENTS_CHANGED_EVENT, refresh);
      clearTimers();
    };
  }, [userId]);
}

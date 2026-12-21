import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { useNotification } from '@/system/services/NotificationRegistry';

const control =
  'rounded px-2 py-1 hover:bg-gray-500/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current';

export default function NotificationCenter() {
  const { theme } = useTheme();
  const { t, locale } = useI18n();
  const {
    history = [],
    unreadCount = 0,
    markAsRead,
    dismissHistory,
    clearHistory,
    doNotDisturb,
    setDoNotDisturb,
  } = useNotification();
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  const trigger = useRef(null);
  const heading = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    heading.current?.focus();
    const outside = (event) => {
      if (!root.current?.contains(event.target)) setOpen(false);
    };
    const escape = (event) => {
      if (
        event.key === 'Escape' &&
        root.current?.contains(document.activeElement)
      ) {
        event.stopPropagation();
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('mousedown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('mousedown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  const groups = new Map();
  for (const entry of history) {
    const key = `apps.${entry.appId}`;
    const translated = t(key);
    const group = entry.appId
      ? translated === key
        ? entry.appId
        : translated
      : t('notifications.system');
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push(entry);
  }

  return (
    <div ref={root} className="relative">
      <button
        ref={trigger}
        type="button"
        aria-label={t('notifications.bell', { count: unreadCount })}
        aria-expanded={open}
        aria-controls={open ? 'notification-center' : undefined}
        onClick={() => setOpen(!open)}
        className="relative rounded bg-black/40 p-2 text-white hover:bg-black/60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
      >
        <svg
          aria-hidden="true"
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
        </svg>
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 rounded-full bg-blue-600 px-1 text-xs text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <motion.section
          id="notification-center"
          aria-labelledby="notification-center-title"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className={`absolute bottom-14 right-0 w-80 max-w-[90vw] rounded-lg p-4 shadow-xl ${theme.startMenu} ${theme.text.startMenu}`}
        >
          <h2
            id="notification-center-title"
            ref={heading}
            tabIndex={-1}
            className="font-semibold"
          >
            {t('notifications.title')}
          </h2>
          <div className="my-2 flex flex-wrap items-center justify-between gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={Boolean(doNotDisturb)}
                onChange={(event) => setDoNotDisturb(event.target.checked)}
              />
              {t('notifications.dnd')}
            </label>
            <button
              type="button"
              className={control}
              disabled={!history.length}
              onClick={() => {
                clearHistory();
                heading.current?.focus();
              }}
            >
              {t('notifications.clear')}
            </button>
          </div>
          <div className="max-h-[55vh] overflow-y-auto">
            {!history.length && <p>{t('notifications.empty')}</p>}
            {Array.from(groups, ([name, entries]) => (
              <section key={name} className="mb-3">
                <h3 className="text-sm font-semibold">{name}</h3>
                <ul>
                  {entries.map((entry) => (
                    <li
                      key={entry.id}
                      className="my-1 border-b border-current py-2"
                    >
                      {entry.title && (
                        <p className="font-medium">{entry.title}</p>
                      )}
                      <p className="break-words text-sm">{entry.message}</p>
                      <p className="text-xs opacity-80">
                        {new Date(entry.timestamp).toLocaleString(locale)}
                        {!entry.read && ` · ${t('notifications.unread')}`}
                      </p>
                      <div className="flex gap-2 text-xs">
                        {!entry.read && (
                          <button
                            type="button"
                            className={control}
                            onClick={() => {
                              markAsRead(entry.id);
                              heading.current?.focus();
                            }}
                          >
                            {t('notifications.markRead')}
                          </button>
                        )}
                        <button
                          type="button"
                          className={control}
                          onClick={() => {
                            dismissHistory(entry.id);
                            heading.current?.focus();
                          }}
                        >
                          {t('notifications.dismiss')}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </motion.section>
      )}
    </div>
  );
}

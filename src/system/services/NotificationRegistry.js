// src/system/services/NotificationRegistry.js
import {
  createContext,
  useContext,
  useState,
  useRef,
  useEffect,
  useCallback,
} from 'react';
import { useTheme } from '@/context/ThemeContext';

const NotificationContext = createContext();
const HISTORY_LIMIT = 100;
const MAX_VISIBLE_TOASTS = 5;
const bypassesDnd = (toast) => toast.persistent || Boolean(toast.action);

function readHistory(key) {
  if (!key || typeof window === 'undefined') return [];
  try {
    const entries = JSON.parse(window.localStorage.getItem(key) || '[]');
    return Array.isArray(entries)
      ? entries
          .filter(
            (entry) =>
              entry &&
              typeof entry.id === 'string' &&
              typeof entry.message === 'string' &&
              Number.isFinite(entry.timestamp) &&
              typeof entry.read === 'boolean',
          )
          .slice(0, HISTORY_LIMIT)
          .map((entry) => ({
            id: entry.id,
            message: entry.message.slice(0, 2000),
            timestamp: entry.timestamp,
            read: entry.read,
            type: typeof entry.type === 'string' ? entry.type : 'info',
            appId: typeof entry.appId === 'string' ? entry.appId : null,
            title: typeof entry.title === 'string' ? entry.title : null,
          }))
      : [];
  } catch {
    return [];
  }
}

// Keep history isolated by account without remounting the app subtree.
function useNotificationHistory(accountId) {
  const key = accountId ? `orbitos:notification-history:${accountId}` : null;
  const [store, setStore] = useState({ key: null, entries: [] });

  const memory = useRef({ key: null, entries: [] });
  const dirty = useRef(false);
  const activeKey = useRef(key);
  activeKey.current = key;

  useEffect(() => {
    const sync = () => {
      const entries = readHistory(key);
      dirty.current = false;
      memory.current = { key, entries };
      setStore({ key, entries });
    };
    sync();
    const onStorage = (event) => {
      if (event.key === key || event.key === null) sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  const update = (transform) => {
    if (!key || activeKey.current !== key) return;
    let entries;
    try {
      // Read at mutation time, not from an outdated render or another tab.
      window.localStorage.getItem(key);
      entries = transform(
        dirty.current && memory.current.key === key
          ? memory.current.entries
          : readHistory(key),
      );
      window.localStorage.setItem(key, JSON.stringify(entries));
      dirty.current = false;
    } catch {
      dirty.current = true;
      entries ??= transform(
        memory.current.key === key ? memory.current.entries : [],
      );
    }
    memory.current = { key, entries };
    setStore({ key, entries });
  };

  return {
    history: store.key === key ? store.entries : [],
    record: (entry) =>
      update((entries) => [entry, ...entries].slice(0, HISTORY_LIMIT)),
    markAsRead: (id) =>
      update((entries) =>
        entries.map((entry) =>
          entry.id === id ? { ...entry, read: true } : entry,
        ),
      ),
    dismissHistory: (id) =>
      update((entries) => entries.filter((entry) => entry.id !== id)),
    clearHistory: () => update(() => []),
  };
}

export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (!context) {
    throw new Error('useNotification must be used within NotificationProvider');
  }
  return context;
};

export const NotificationProvider = ({ children, accountId }) => {
  const { history, record, markAsRead, dismissHistory, clearHistory } =
    useNotificationHistory(accountId);
  const [dndState, setDndState] = useState({ accountId: null, enabled: false });
  const [toastState, setToastState] = useState({
    accountId,
    notifications: [],
    queue: [],
  });
  const dndKey = accountId ? `orbitos:notification-dnd:${accountId}` : null;
  const dndRef = useRef(false);
  const activeAccount = useRef(accountId);
  activeAccount.current = accountId;
  const doNotDisturb = dndState.accountId === accountId && dndState.enabled;

  const applyDnd = useCallback(
    (enabled) => {
      dndRef.current = enabled;
      setDndState({ accountId, enabled });
      if (!enabled) return;

      // Drop ordinary toasts from both lists without changing history.
      // Fill freed slots with waiting actions and persistent notices in order.
      setToastState((current) => {
        if (current.accountId !== accountId) return current;
        const kept = [...current.notifications, ...current.queue].filter(
          bypassesDnd,
        );
        return {
          accountId,
          notifications: kept.slice(0, MAX_VISIBLE_TOASTS),
          queue: kept.slice(MAX_VISIBLE_TOASTS),
        };
      });
    },
    [accountId],
  );

  useEffect(() => {
    const sync = () => {
      let enabled = false;
      try {
        enabled = Boolean(dndKey && localStorage.getItem(dndKey) === 'true');
      } catch {
        // Storage may be unavailable.
      }
      applyDnd(enabled);
    };
    sync();
    const onStorage = (event) => {
      if (event.key === dndKey || event.key === null) sync();
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [applyDnd, dndKey]);

  const setDoNotDisturb = (enabled) => {
    if (activeAccount.current !== accountId) return;
    applyDnd(enabled);
    try {
      if (dndKey) localStorage.setItem(dndKey, String(enabled));
    } catch {
      // Keep the setting in memory when storage is unavailable.
    }
  };
  useEffect(() => {
    setToastState((current) =>
      current.accountId === accountId
        ? current
        : { accountId, notifications: [], queue: [] },
    );
  }, [accountId]);
  const nextFallbackId = useRef(0);
  const fallbackPrefix = useRef(null);

  // options.action = { label, onClick } adds a button to the toast;
  // options.persistent keeps it on screen until the button or close is used.
  const showNotification = (
    message,
    type = 'info',
    duration = 5000,
    options = {},
  ) => {
    if (activeAccount.current !== accountId) return;
    // Self-hosted HTTP deployments may not have crypto.randomUUID.
    if (!fallbackPrefix.current) {
      fallbackPrefix.current = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    }
    const id =
      globalThis.crypto?.randomUUID?.() ??
      `notification-${fallbackPrefix.current}-${++nextFallbackId.current}`;
    const notification = {
      id,
      message,
      type,
      duration,
      action: options.action || null,
      persistent: Boolean(options.persistent),
    };

    if (options.history !== false) {
      record({
        id,
        message: String(message).slice(0, 2000),
        type,
        timestamp: Date.now(),
        read: false,
        appId: typeof options.appId === 'string' ? options.appId : null,
        title: typeof options.title === 'string' ? options.title : null,
      });
    }

    if (dndRef.current && !bypassesDnd(notification)) return;

    setToastState((current) => {
      const { notifications, queue } =
        current.accountId === accountId
          ? current
          : { notifications: [], queue: [] };
      if (notifications.length < MAX_VISIBLE_TOASTS) {
        return {
          accountId,
          notifications: [...notifications, notification],
          queue,
        };
      }
      return { accountId, notifications, queue: [...queue, notification] };
    });
  };

  const removeNotification = (id) => {
    setToastState((state) => {
      const { notifications, queue } = state;
      const remaining = notifications.filter(
        (notification) => notification.id !== id,
      );
      if (remaining.length === notifications.length) {
        return state;
      }

      const [next, ...pending] = queue;
      return {
        accountId: state.accountId,
        notifications: next ? [...remaining, next] : remaining,
        queue: pending,
      };
    });
  };

  return (
    <NotificationContext.Provider
      value={{
        showNotification,
        history,
        unreadCount: history.filter((entry) => !entry.read).length,
        markAsRead,
        dismissHistory,
        clearHistory,
        doNotDisturb,
        setDoNotDisturb,
      }}
    >
      {children}
      <NotificationToaster
        notifications={
          toastState.accountId === accountId ? toastState.notifications : []
        }
        onRemove={removeNotification}
      />
    </NotificationContext.Provider>
  );
};

const NotificationItem = ({ notification, theme, onRemove }) => {
  const [isPaused, setIsPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState(notification.duration - 500);
  const [isExiting, setIsExiting] = useState(false);
  const timerRef = useRef(null);
  const startTimeRef = useRef(Date.now() + 500);

  useEffect(() => {
    setTimeLeft(notification.duration - 500);
    startTimeRef.current = Date.now() + 500;
    setIsExiting(false);
    setIsPaused(false);
  }, [notification.id, notification.duration]);

  useEffect(() => {
    if (notification.persistent) return undefined;
    const updateTimer = () => {
      if (!isPaused && !isExiting) {
        const elapsed = Date.now() - startTimeRef.current;
        const remaining = Math.max(0, notification.duration - 500 - elapsed);
        setTimeLeft(remaining);

        if (remaining <= 0) {
          setIsExiting(true);
          setTimeout(() => onRemove(notification.id), 300);
          return;
        }
      }
      timerRef.current = requestAnimationFrame(updateTimer);
    };

    const timer = setTimeout(() => {
      timerRef.current = requestAnimationFrame(updateTimer);
    }, 500);

    return () => {
      clearTimeout(timer);
      if (timerRef.current) {
        cancelAnimationFrame(timerRef.current);
      }
    };
  }, [
    isPaused,
    isExiting,
    notification.id,
    notification.duration,
    notification.persistent,
    onRemove,
  ]);

  const dismiss = () => {
    setIsExiting(true);
    setTimeout(() => onRemove(notification.id), 300);
  };

  const secondsLeft = Math.ceil(timeLeft / 1000);
  const progressPercent = notification.persistent
    ? 100
    : (timeLeft / (notification.duration - 500)) * 100;
  const borderOpacity = Math.max(0.1, progressPercent / 100);

  const formatMessage = (message) => {
    if (message.length <= 50) return message;

    const firstLine = message.substring(0, 50);
    const remaining = message.substring(50);

    if (remaining.length <= 47) {
      return `${firstLine}\n${remaining}`;
    }

    const secondLine = remaining.substring(0, 47) + '...';
    return `${firstLine}\n${secondLine}`;
  };

  return (
    <div
      className={`relative px-8 py-4 rounded-lg ${theme.notification} shadow-lg flex items-center gap-4 overflow-hidden ${
        isExiting ? 'orbitos-toast-exit' : 'orbitos-toast-enter'
      }`}
      style={{
        minWidth: '300px',
        border: `2px solid rgba(59, 130, 246, ${borderOpacity})`,
      }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        setIsPaused(false);
        startTimeRef.current =
          Date.now() - (notification.duration - 500 - timeLeft);
      }}
    >
      <div
        className="absolute inset-0 pointer-events-none orbitos-toast-progress"
        style={{
          '--toast-progress': `${100 - progressPercent}%`,
        }}
      />
      <div className="flex-1 relative z-10 ms-2">
        <div className="whitespace-pre-line text-sm leading-5">
          {formatMessage(notification.message)}
        </div>
        {notification.action && (
          <button
            type="button"
            className="mt-2 px-3 py-1 rounded-md text-sm font-medium bg-blue-600 text-white hover:bg-blue-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
            onClick={() => {
              notification.action.onClick();
              dismiss();
            }}
          >
            {notification.action.label}
          </button>
        )}
      </div>
      {notification.persistent ? (
        <button
          type="button"
          aria-label="Dismiss"
          className="relative z-10 p-1 rounded text-gray-500 hover:text-gray-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
          onClick={dismiss}
        >
          <svg
            className="w-4 h-4"
            fill="currentColor"
            viewBox="0 0 20 20"
            aria-hidden="true"
          >
            <path
              fillRule="evenodd"
              d="M4.293 4.293a1 1 0 011.414 0L10 8.586l4.293-4.293a1 1 0 111.414 1.414L11.414 10l4.293 4.293a1 1 0 01-1.414 1.414L10 11.414l-4.293 4.293a1 1 0 01-1.414-1.414L8.586 10 4.293 5.707a1 1 0 010-1.414z"
              clipRule="evenodd"
            />
          </svg>
        </button>
      ) : (
        <div className="flex flex-col items-center border-s border-gray-400 ps-4 pe-2 relative z-10">
          <svg
            className="w-5 h-5 text-gray-500 mb-1"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
              clipRule="evenodd"
            />
          </svg>
          <span className="text-sm font-mono text-gray-600">
            {secondsLeft}s
          </span>
        </div>
      )}
    </div>
  );
};

const NotificationToaster = ({ notifications, onRemove }) => {
  const { theme } = useTheme();

  return (
    <div
      style={{
        position: 'fixed',
        top: '24px',
        insetInlineEnd: '24px',
        zIndex: 999999,
        display: 'flex',
        flexDirection: 'column',
        gap: '12px',
      }}
    >
      {notifications.map((notification) => (
        <NotificationItem
          key={notification.id}
          notification={notification}
          theme={theme}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
};

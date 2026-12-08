import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import {
  NotificationProvider,
  useNotification,
} from '@/system/services/NotificationRegistry';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: {} }),
}));

function NotificationTrigger({ notifications }) {
  const { showNotification } = useNotification();

  return (
    <button
      type="button"
      onClick={() => {
        for (const [message, duration] of notifications) {
          showNotification(message, 'info', duration);
        }
      }}
    >
      Show notifications
    </button>
  );
}

test('notifications created in the same millisecond expire independently', () => {
  jest.useFakeTimers();

  try {
    render(
      <NotificationProvider>
        <NotificationTrigger
          notifications={[
            ['First notification', 1000],
            ['Second notification', 2500],
          ]}
        />
      </NotificationProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show notifications' }));
    expect(screen.getByText('First notification')).toBeInTheDocument();
    expect(screen.getByText('Second notification')).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(1500));
    expect(screen.queryByText('First notification')).not.toBeInTheDocument();
    expect(screen.getByText('Second notification')).toBeInTheDocument();

    act(() => jest.advanceTimersByTime(1500));
    expect(screen.queryByText('Second notification')).not.toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

test('promotes queued notifications once and in order in Strict Mode', () => {
  jest.useFakeTimers();

  try {
    render(
      <StrictMode>
        <NotificationProvider>
          <NotificationTrigger
            notifications={[
              ['First to expire', 1000],
              ['Second to expire', 1000],
              ['Third to expire', 3000],
              ['Visible A', 8000],
              ['Visible B', 8000],
              ['First in queue', 8000],
              ['Second in queue', 8000],
              ['Third in queue', 8000],
            ]}
          />
        </NotificationProvider>
      </StrictMode>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Show notifications' }));
    expect(screen.queryByText('First in queue')).not.toBeInTheDocument();
    expect(screen.queryByText('Second in queue')).not.toBeInTheDocument();
    expect(screen.queryByText('Third in queue')).not.toBeInTheDocument();

    act(() => jest.advanceTimersByTime(1500));
    expect(screen.queryByText('First to expire')).not.toBeInTheDocument();
    expect(screen.queryByText('Second to expire')).not.toBeInTheDocument();
    expect(screen.getByText('First in queue')).toBeInTheDocument();
    expect(screen.getByText('Second in queue')).toBeInTheDocument();
    expect(screen.queryByText('Third in queue')).not.toBeInTheDocument();

    act(() => jest.advanceTimersByTime(2000));
    expect(screen.queryByText('Third to expire')).not.toBeInTheDocument();
    expect(screen.getByText('First in queue')).toBeInTheDocument();
    expect(screen.getByText('Second in queue')).toBeInTheDocument();
    expect(screen.getByText('Third in queue')).toBeInTheDocument();
  } finally {
    jest.useRealTimers();
  }
});

function HistoryControls() {
  const {
    showNotification,
    history,
    unreadCount,
    markAsRead,
    dismissHistory,
    clearHistory,
  } = useNotification();

  return (
    <>
      <button
        type="button"
        onClick={() => showNotification('History message', 'info', 5000)}
      >
        Record notification
      </button>
      <button
        type="button"
        onClick={() => {
          for (let i = 0; i < 105; i += 1) {
            showNotification(`Message ${i}`);
          }
        }}
      >
        Fill history
      </button>
      <output data-testid="history-count">{history.length}</output>
      <output data-testid="unread-count">{unreadCount}</output>
      <button type="button" onClick={() => markAsRead(history[0]?.id)}>
        Mark read
      </button>
      <button type="button" onClick={() => dismissHistory(history[0]?.id)}>
        Dismiss history
      </button>
      <button type="button" onClick={clearHistory}>
        Clear history
      </button>
    </>
  );
}

describe('notification history', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => window.localStorage.clear());

  test('persists history and read state for the same account', () => {
    const { unmount } = render(
      <StrictMode>
        <NotificationProvider accountId="alice">
          <HistoryControls />
        </NotificationProvider>
      </StrictMode>,
    );

    fireEvent.click(screen.getByText('Record notification'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('1');
    expect(screen.getByTestId('unread-count')).toHaveTextContent('1');
    fireEvent.click(screen.getByText('Mark read'));
    expect(screen.getByTestId('unread-count')).toHaveTextContent('0');
    unmount();

    render(
      <NotificationProvider accountId="alice">
        <HistoryControls />
      </NotificationProvider>,
    );
    expect(screen.getByTestId('history-count')).toHaveTextContent('1');
    expect(screen.getByTestId('unread-count')).toHaveTextContent('0');
    fireEvent.click(screen.getByText('Dismiss history'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('0');
  });

  test('isolates history on account switches and ignores anonymous toasts', () => {
    const view = (accountId) => (
      <NotificationProvider accountId={accountId}>
        <HistoryControls />
      </NotificationProvider>
    );
    const { rerender } = render(view('alice'));
    fireEvent.click(screen.getByText('Record notification'));
    rerender(view('bob'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('0');
    rerender(view(undefined));
    fireEvent.click(screen.getByText('Record notification'));
    rerender(view('alice'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('1');
  });

  test('caps history at 100 including queued notifications and clears it', () => {
    render(
      <NotificationProvider accountId="alice">
        <HistoryControls />
      </NotificationProvider>,
    );
    fireEvent.click(screen.getByText('Fill history'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('100');
    const entries = JSON.parse(
      window.localStorage.getItem('orbitos:notification-history:alice'),
    );
    expect(entries[0].message).toBe('Message 104');
    expect(entries[99].message).toBe('Message 5');
    fireEvent.click(screen.getByText('Clear history'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('0');
    expect(screen.getByTestId('unread-count')).toHaveTextContent('0');
  });

  test('recovers from malformed stored history', () => {
    window.localStorage.setItem('orbitos:notification-history:alice', '{');
    render(
      <NotificationProvider accountId="alice">
        <HistoryControls />
      </NotificationProvider>,
    );
    expect(screen.getByTestId('history-count')).toHaveTextContent('0');
    fireEvent.click(screen.getByText('Record notification'));
    expect(screen.getByTestId('history-count')).toHaveTextContent('1');
  });
});

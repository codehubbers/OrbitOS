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

import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  NotificationProvider,
  useNotification,
} from '@/system/services/NotificationRegistry';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: {} }),
}));

function NotificationTrigger() {
  const { showNotification } = useNotification();

  return (
    <button
      type="button"
      onClick={() => {
        showNotification('First notification', 'info', 1000);
        showNotification('Second notification', 'info', 2500);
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
        <NotificationTrigger />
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

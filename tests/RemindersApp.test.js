import { fireEvent, render, screen } from '@testing-library/react';
import RemindersApp from '@/pages/apps/reminders';
import { REMINDERS_STORAGE_KEY } from '@/lib/reminders';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      window: { border: 'border-white' },
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        toolbar: 'bg-black',
        toolbar_button_active: 'bg-yellow-400 text-black',
        button: 'border text-white',
        button_subtle_hover: 'hover:bg-gray-800',
        input: 'bg-black text-white border',
        table: 'bg-black border',
        badge: 'bg-gray-700 text-white',
      },
    },
  }),
}));

describe('RemindersApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('adds, completes, snoozes, and deletes reminders with persistence', () => {
    render(<RemindersApp />);
    expect(screen.getByText('No reminders in this view.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Reminder title'), {
      target: { value: 'Call dentist' },
    });
    fireEvent.change(screen.getByLabelText('Priority'), {
      target: { value: 'high' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    expect(screen.getByText('Call dentist')).toBeInTheDocument();
    expect(
      JSON.parse(window.localStorage.getItem(REMINDERS_STORAGE_KEY)),
    ).toHaveLength(1);

    fireEvent.click(
      screen.getByRole('button', { name: 'Snooze Call dentist by 10 minutes' }),
    );
    const snoozed = JSON.parse(
      window.localStorage.getItem(REMINDERS_STORAGE_KEY),
    )[0];
    expect(snoozed.dueAt).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Mark Call dentist as complete'));
    fireEvent.click(screen.getByRole('button', { name: /Completed/i }));
    expect(screen.getByText('Call dentist')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete Call dentist' }),
    );
    expect(
      JSON.parse(window.localStorage.getItem(REMINDERS_STORAGE_KEY)),
    ).toHaveLength(0);
  });

  it('filters reminders via search input', () => {
    render(<RemindersApp />);
    fireEvent.change(screen.getByLabelText('Reminder title'), {
      target: { value: 'Buy milk' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    fireEvent.change(screen.getByLabelText('Reminder title'), {
      target: { value: 'Send report' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Add' }));

    fireEvent.change(screen.getByLabelText('Search reminders'), {
      target: { value: 'milk' },
    });
    expect(screen.getByText('Buy milk')).toBeInTheDocument();
    expect(screen.queryByText('Send report')).not.toBeInTheDocument();
  });
});

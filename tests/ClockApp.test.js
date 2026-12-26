import { fireEvent, render, screen } from '@testing-library/react';
import ClockApp from '@/pages/apps/clock';
import { CLOCK_STORAGE_KEY } from '@/lib/clock';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        toolbar: 'bg-black',
        toolbarButton: 'text-white',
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

jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: jest.fn() }),
}));

describe('ClockApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders World Clock with digital view and lets user switch to analog and 12h format', () => {
    render(<ClockApp />);
    expect(screen.getByRole('tab', { name: 'World Clock' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Toggle clock style' }));
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0);

    fireEvent.click(
      screen.getByRole('button', { name: 'Toggle 12 or 24 hour format' }),
    );
    expect(
      screen.getByRole('button', { name: 'Toggle 12 or 24 hour format' }),
    ).toHaveTextContent('12h');
  });

  it('adds, pins, and removes world timezones and persists them', () => {
    render(<ClockApp />);
    fireEvent.click(screen.getByRole('button', { name: '+ Add Timezone' }));
    fireEvent.change(screen.getByLabelText('Search timezones'), {
      target: { value: 'Sydney' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Sydney/i }));

    expect(screen.getByText('Sydney')).toBeInTheDocument();
    const saved = JSON.parse(window.localStorage.getItem(CLOCK_STORAGE_KEY));
    expect(saved.zones).toContain('Australia/Sydney');

    fireEvent.click(
      screen.getByRole('button', { name: 'Set Sydney as primary clock' }),
    );
    expect(
      JSON.parse(window.localStorage.getItem(CLOCK_STORAGE_KEY)).primaryZone,
    ).toBe('Australia/Sydney');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Sydney' }));
    expect(
      JSON.parse(window.localStorage.getItem(CLOCK_STORAGE_KEY)).zones,
    ).not.toContain('Australia/Sydney');
  });

  it('switches to Stopwatch and Timer tabs', () => {
    render(<ClockApp />);
    fireEvent.click(screen.getByRole('tab', { name: 'Stopwatch' }));
    expect(screen.getByText('00:00.00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: 'Timer' }));
    expect(screen.getByText('05:00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '10m' }));
    expect(screen.getByText('10:00')).toBeInTheDocument();
  });
});

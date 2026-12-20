import { fireEvent, render, screen } from '@testing-library/react';
import Monitor from '@/pages/apps/monitor';

let mockLocale = 'en';
let mockOpenApps = [];
const mockDispatch = jest.fn();

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = jest.requireActual('@/lib/i18n');
    return {
      locale: mockLocale,
      t: (key, vars) =>
        translate(messagesFor(mockLocale), messagesFor('en'), key, vars),
    };
  },
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'light',
      app: {
        bg: '',
        text: '',
        table: '',
        tableHeader: '',
        tableCell: '',
      },
    },
  }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    state: { openApps: mockOpenApps },
    dispatch: mockDispatch,
  }),
}));

beforeEach(() => {
  mockLocale = 'en';
  mockOpenApps = [];
  mockDispatch.mockClear();
});

describe('Monitor', () => {
  it('renders localized resource cards and empty state in English', () => {
    render(<Monitor />);
    expect(screen.getByText('CPU Usage')).toBeInTheDocument();
    expect(screen.getByText('RAM Usage')).toBeInTheDocument();
    expect(screen.getByText('Storage Used')).toBeInTheDocument();
    expect(screen.getByText('Running Processes')).toBeInTheDocument();
    expect(screen.getByText('0 processes')).toBeInTheDocument();
    expect(
      screen.getByText('No apps are currently running.'),
    ).toBeInTheDocument();
  });

  it('uses singular count, translates built-in app names, and closes apps', () => {
    mockOpenApps = [{ id: 'browser', name: 'Browser', processId: 101 }];
    render(<Monitor />);

    expect(screen.getByText('1 process')).toBeInTheDocument();
    expect(screen.getByText('Browser')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close Browser' }));
    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'CLOSE_APP',
      payload: 'browser',
    });
  });

  it('renders localized UI, plural counts, and app names in another locale', () => {
    mockLocale = 'de';
    mockOpenApps = [
      { id: 'monitor', name: 'System Monitor', processId: 101 },
      { id: 'custom-widget', name: 'Custom Widget', processId: 102 },
    ];
    render(<Monitor />);

    expect(screen.getByText('CPU-Auslastung')).toBeInTheDocument();
    expect(screen.getByText('Laufende Prozesse')).toBeInTheDocument();
    expect(screen.getByText('2 Prozesse')).toBeInTheDocument();
    expect(screen.getByText('Systemmonitor')).toBeInTheDocument();
    expect(screen.getByText('Custom Widget')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Systemmonitor schließen' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Custom Widget schließen' }),
    ).toBeInTheDocument();
  });
});

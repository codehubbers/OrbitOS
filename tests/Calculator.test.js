import { fireEvent, render, screen } from '@testing-library/react';
import Calculator from '@/pages/apps/calculator';

let mockLocale = 'en';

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

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    state: { activeApp: 'calculator' },
  }),
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: { text: '' },
      calculator: {
        bg: '',
        displaySubtext: '',
        historyToggle: '',
        display: '',
        displayText: '',
        memoryButton: '',
        numberButton: '',
        operatorButton: '',
        functionButton: '',
        equalsButton: '',
        historyPanel: '',
        historyTitle: '',
        historyMuted: '',
        historyAction: '',
        historyItem: '',
        historyItemHoverText: '',
        historyResult: '',
      },
    },
  }),
}));

beforeEach(() => {
  mockLocale = 'en';
  window.localStorage.clear();
});

describe('Calculator', () => {
  it('renders localized UI and history panel in English', () => {
    render(<Calculator />);
    expect(
      screen.getByRole('heading', { name: 'Calculator' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Ready for a calculation')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Memory clear' }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /History/ }));
    expect(screen.getByText('Recent calculations')).toBeInTheDocument();
    expect(
      screen.getByText('Your calculations will appear here.'),
    ).toBeInTheDocument();
  });

  it('translates evaluation errors and UI when locale changes', () => {
    mockLocale = 'de';
    render(<Calculator />);

    expect(
      screen.getByRole('heading', { name: 'Rechner' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Bereit für eine Berechnung')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '÷' }));
    fireEvent.click(screen.getByRole('button', { name: '0' }));
    fireEvent.click(screen.getByRole('button', { name: '=' }));

    expect(screen.getByText('Fehler')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Division durch null nicht möglich',
    );
  });

  it('keeps calculating from a result shown in exponent notation', () => {
    render(<Calculator />);

    const press = (name) =>
      fireEvent.click(screen.getByRole('button', { name }));

    ['1', '÷', '1', '0', '0', '0', '0', '0', '0', '0', '='].forEach(press);
    expect(screen.getAllByText('1e-7').length).toBeGreaterThan(0);

    ['+', '1', '='].forEach(press);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getAllByText('1.0000001').length).toBeGreaterThan(0);
  });
});

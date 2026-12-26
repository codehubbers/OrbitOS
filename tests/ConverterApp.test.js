import { fireEvent, render, screen } from '@testing-library/react';
import ConverterApp from '@/pages/apps/converter';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        toolbar_button_active: 'bg-yellow-400 text-black',
        button: 'border text-white',
        input: 'bg-black text-white border',
        table: 'bg-black border',
        badge: 'bg-gray-700 text-white',
      },
    },
  }),
}));

describe('ConverterApp', () => {
  it('converts length and temperature accurately', () => {
    render(<ConverterApp />);
    fireEvent.change(screen.getByLabelText('Value to convert'), {
      target: { value: '1000' },
    });
    expect(screen.getByTestId('conversion-result')).toHaveTextContent('1 km');

    fireEvent.click(screen.getByRole('tab', { name: 'Temperature' }));
    fireEvent.change(screen.getByLabelText('Value to convert'), {
      target: { value: '0' },
    });
    expect(screen.getByTestId('conversion-result')).toHaveTextContent('32 f');
  });

  it('swaps units and saves to history', () => {
    render(<ConverterApp />);
    fireEvent.click(screen.getByRole('button', { name: 'Swap units' }));
    expect(screen.getByTestId('conversion-result')).toHaveTextContent('1000 m');

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('1 km = 1000 m')).toBeInTheDocument();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import RecorderApp from '@/pages/apps/recorder';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        button: 'border text-white',
        table: 'bg-black border',
      },
    },
  }),
}));

describe('RecorderApp', () => {
  it('renders ready state and shows fallback when MediaRecorder is unavailable', () => {
    render(<RecorderApp />);
    expect(screen.getByText('Ready')).toBeInTheDocument();
    expect(screen.getByText('00:00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Record' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/not supported/i);
  });
});

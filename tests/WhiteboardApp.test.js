import { fireEvent, render, screen } from '@testing-library/react';
import WhiteboardApp from '@/pages/apps/whiteboard';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        toolbar: 'bg-black',
        toolbarButton: 'text-white',
        toolbar_button_active: 'bg-yellow-400 text-black',
        button: 'border text-white',
        input: 'bg-black text-white border',
      },
    },
  }),
}));

describe('WhiteboardApp', () => {
  it('places text nodes and supports undo, redo, and clear', () => {
    render(<WhiteboardApp />);
    fireEvent.click(screen.getByRole('button', { name: 'Text' }));
    fireEvent.change(screen.getByLabelText('Label text'), {
      target: { value: 'API Node' },
    });

    const canvas = screen.getByLabelText('Whiteboard canvas');
    fireEvent.pointerDown(canvas, { clientX: 50, clientY: 50 });
    expect(screen.getByText('API Node')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.queryByText('API Node')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByText('API Node')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(screen.queryByText('API Node')).not.toBeInTheDocument();
  });
});

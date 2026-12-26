import { fireEvent, render, screen } from '@testing-library/react';
import ColorPickerApp, { PALETTE_STORAGE_KEY } from '@/pages/apps/colorpicker';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-300',
        button: 'border text-white',
        input: 'bg-black text-white border',
        table: 'bg-black border',
      },
    },
  }),
}));

describe('ColorPickerApp', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('computes contrast ratio and saves colors to palette', () => {
    render(<ColorPickerApp />);
    expect(screen.getByText(/OrbitOS Contrast Preview/i)).toBeInTheDocument();
    expect(screen.getByText(/WCAG AA Pass/i)).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Save' })[0]);
    expect(
      JSON.parse(window.localStorage.getItem(PALETTE_STORAGE_KEY)),
    ).toContain('#1d4ed8');
  });
});

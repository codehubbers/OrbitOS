// Window controls of EnhancedWindow, the window Notes opens in.
import { fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/context/ThemeContext';
import EnhancedWindow from '@/components/EnhancedWindow';
import { TASKBAR_HEIGHT } from '@/system/config/window';

const mockDispatch = jest.fn();
jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: mockDispatch }),
}));
jest.mock('framer-motion', () => {
  const { forwardRef } = jest.requireActual('react');
  return {
    motion: {
      div: forwardRef(function MotionDiv(
        { children, initial, animate, exit, transition, ...props },
        ref,
      ) {
        return (
          <div ref={ref} {...props}>
            {children}
          </div>
        );
      }),
    },
    AnimatePresence: ({ children }) => <>{children}</>,
  };
});

// Notes receives setMarkdownActions from the window, so use a component.
const NoteBody = () => <p>note body</p>;

const notes = { id: 'notes', name: 'Notes', zIndex: 1, isMinimized: false };

const renderWindow = (app = notes) =>
  render(
    <ThemeProvider>
      <EnhancedWindow app={app}>
        <NoteBody />
      </EnhancedWindow>
    </ThemeProvider>,
  );

const frame = () => screen.getByText('note body').closest('[tabindex="-1"]');

beforeEach(() => {
  mockDispatch.mockClear();
  window.innerWidth = 1200;
  window.innerHeight = 800;
});

it('minimizes with the same payload as other windows', () => {
  renderWindow();
  fireEvent.click(screen.getByRole('button', { name: 'Minimize window' }));
  expect(mockDispatch).toHaveBeenCalledWith({
    type: 'MINIMIZE_APP',
    payload: { appId: 'notes' },
  });
});

it('hides the window while it is minimized', () => {
  renderWindow({ ...notes, isMinimized: true });
  expect(screen.queryByText('note body')).toBeNull();
});

it('uses the same yellow minimize dot as other windows', () => {
  renderWindow();
  const minimize = screen.getByRole('button', { name: 'Minimize window' });
  expect(minimize.className).toMatch(/bg-yellow-500/);
  expect(minimize.className).not.toMatch(/orange/);
});

it('maximizes above the taskbar and restores', () => {
  renderWindow();
  fireEvent.click(screen.getByRole('button', { name: 'Maximize window' }));
  expect(frame().style.width).toBe('1200px');
  expect(frame().style.height).toBe(`${800 - TASKBAR_HEIGHT}px`);
  expect(frame().style.left).toBe('0px');

  fireEvent.click(screen.getByRole('button', { name: 'Restore window' }));
  expect(frame().style.width).toBe('700px');
  expect(frame().style.height).toBe('500px');
});

it('toggles maximize on a title bar double click', () => {
  renderWindow();
  fireEvent.doubleClick(screen.getByText('Notes'));
  expect(
    screen.getByRole('button', { name: 'Restore window' }),
  ).toBeInTheDocument();
});

it("doesn't start a drag from the window buttons", () => {
  renderWindow();
  fireEvent.mouseDown(screen.getByRole('button', { name: 'Close window' }));
  expect(mockDispatch).not.toHaveBeenCalledWith(
    expect.objectContaining({ type: 'SET_ACTIVE_APP' }),
  );
});

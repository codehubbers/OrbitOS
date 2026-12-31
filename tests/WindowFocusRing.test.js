/**
 * @fileoverview Visible keyboard focus on the window controls (#81).
 *
 * The ring uses `outline-current`, i.e. the button's text colour. Neither the
 * title bar nor the desktop sets one, so the controls' container must carry
 * the theme's window text colour, or the ring is black on the dark themes'
 * black title bars.
 */

import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { AppProvider } from '../src/context/AppContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import Window from '../src/components/Window';
import EnhancedWindow from '../src/components/EnhancedWindow';
import { focusRing } from '../src/system/components/WindowTitleBar';
import { lightTheme } from '../src/themes/lightTheme';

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

jest.mock('../src/system/components/SnapPreview', () => {
  return function SnapPreview() {
    return null;
  };
});

const NoteBody = () => <p>note body</p>;

const Providers = ({ children }) => (
  <ThemeProvider>
    <AppProvider>{children}</AppProvider>
  </ThemeProvider>
);

// The Notes window spells "always on top" in lower case, so match loosely.
const CONTROLS = [
  /^enable always on top$/i,
  'Minimize window',
  'Maximize window',
  'Close window',
];

const windows = {
  'standard window': () => (
    <Window
      app={{
        id: 'calculator',
        name: 'Calculator',
        size: { width: 400, height: 500 },
        position: { x: 50, y: 50 },
        isMinimized: false,
        zIndex: 1,
      }}
    >
      <div>calc body</div>
    </Window>
  ),
  'Notes window (EnhancedWindow)': () => (
    <EnhancedWindow
      app={{ id: 'notes', name: 'Notes', zIndex: 1, isMinimized: false }}
    >
      <NoteBody />
    </EnhancedWindow>
  ),
};

beforeEach(() => {
  window.innerWidth = 1200;
  window.innerHeight = 800;
});

describe.each(Object.entries(windows))('%s focus ring (#81)', (_, make) => {
  test('every title-bar control gets the shared focus ring', () => {
    render(<Providers>{make()}</Providers>);

    for (const name of CONTROLS) {
      const button = screen.getByRole('button', { name });
      for (const cls of focusRing.split(' ')) {
        expect(button).toHaveClass(cls);
      }
    }
  });

  test('the controls inherit the theme window text colour for the ring', () => {
    render(<Providers>{make()}</Providers>);

    const controls = screen.getByTestId('window-controls');
    expect(controls).toHaveClass(lightTheme.window.text);
    expect(
      within(controls).getByRole('button', { name: 'Close window' }),
    ).toBeInTheDocument();
  });
});

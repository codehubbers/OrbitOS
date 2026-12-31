/**
 * @fileoverview Windows are exposed to assistive technology as labelled
 * dialogs (#81): role="dialog", named by the text in their title bar.
 * They are not modal, so aria-modal is not set.
 */

import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { AppProvider } from '../src/context/AppContext';
import { ThemeProvider } from '../src/context/ThemeContext';
import Window from '../src/components/Window';
import EnhancedWindow from '../src/components/EnhancedWindow';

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

const calculator = {
  id: 'calculator',
  name: 'Calculator',
  size: { width: 400, height: 500 },
  position: { x: 50, y: 50 },
  isMinimized: false,
  zIndex: 1,
};

const notes = { id: 'notes', name: 'Notes', zIndex: 2, isMinimized: false };

const NoteBody = () => <p>note body</p>;

const Providers = ({ children }) => (
  <ThemeProvider>
    <AppProvider>{children}</AppProvider>
  </ThemeProvider>
);

beforeEach(() => {
  window.innerWidth = 1200;
  window.innerHeight = 800;
});

describe('window dialog role (#81)', () => {
  test('a standard window is a dialog named after its app', () => {
    render(
      <Providers>
        <Window app={calculator}>
          <div>calc body</div>
        </Window>
      </Providers>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Calculator' });
    expect(dialog).toBe(screen.getByTestId('app-window-calculator'));
    expect(within(dialog).getByText('calc body')).toBeInTheDocument();
    expect(dialog).not.toHaveAttribute('aria-modal');
  });

  test('the Notes window (EnhancedWindow) is a dialog named after its title', () => {
    render(
      <Providers>
        <EnhancedWindow app={notes}>
          <NoteBody />
        </EnhancedWindow>
      </Providers>,
    );

    const dialog = screen.getByRole('dialog', { name: 'Notes' });
    expect(dialog).toBe(screen.getByTestId('app-window-notes'));
    expect(dialog).not.toHaveAttribute('aria-modal');
  });

  test('the EnhancedWindow name follows the top bar display title', () => {
    const topBarService = {
      icon: null,
      getDisplayTitle: () => 'Notes - todo.txt',
    };
    render(
      <Providers>
        <EnhancedWindow app={notes} topBarService={topBarService}>
          <NoteBody />
        </EnhancedWindow>
      </Providers>,
    );

    expect(
      screen.getByRole('dialog', { name: 'Notes - todo.txt' }),
    ).toBeInTheDocument();
  });

  test('two open windows get distinct, correct names', () => {
    render(
      <Providers>
        <Window app={calculator}>
          <div>calc body</div>
        </Window>
        <EnhancedWindow app={notes}>
          <NoteBody />
        </EnhancedWindow>
      </Providers>,
    );

    const names = screen
      .getAllByRole('dialog')
      .map((d) => d.getAttribute('aria-labelledby'));
    expect(new Set(names).size).toBe(2);
    expect(screen.getByRole('dialog', { name: 'Calculator' })).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Notes' })).toBeTruthy();
  });

  test('a minimized window is not exposed as a dialog', () => {
    render(
      <Providers>
        <Window app={{ ...calculator, isMinimized: true }}>
          <div>calc body</div>
        </Window>
      </Providers>,
    );

    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

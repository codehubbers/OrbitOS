/**
 * @fileoverview Accessibility tests for WindowTitleBar controls (#81)
 *
 * The title-bar controls are icon-only coloured dots, so each must carry an
 * accessible name describing its action and current state.
 */

import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import WindowTitleBar from '../src/system/components/WindowTitleBar';

const theme = { window: { header: 'header', text: 'text' } };

const renderBar = (props = {}) =>
  render(
    <WindowTitleBar
      app={{ name: 'Notes', alwaysOnTop: false }}
      theme={theme}
      isMaximized={false}
      onMouseDown={() => {}}
      onDoubleClick={() => {}}
      onMinimize={jest.fn()}
      onMaximize={jest.fn()}
      onClose={jest.fn()}
      onToggleAlwaysOnTop={jest.fn()}
      {...props}
    />,
  );

describe('WindowTitleBar accessibility (#81)', () => {
  test('every control has an accessible name', () => {
    renderBar();

    expect(
      screen.getByRole('button', { name: 'Minimize window' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Maximize window' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Close window' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Enable Always on Top' }),
    ).toBeInTheDocument();
  });

  test('the maximize control reflects the restored state', () => {
    renderBar({ isMaximized: true });

    expect(
      screen.getByRole('button', { name: 'Restore window' }),
    ).toBeInTheDocument();
  });

  test('the always-on-top control reflects the enabled state', () => {
    renderBar({ app: { name: 'Notes', alwaysOnTop: true } });

    expect(
      screen.getByRole('button', { name: 'Disable Always on Top' }),
    ).toBeInTheDocument();
  });

  test('controls are keyboard-focusable and invoke their handlers', () => {
    const onClose = jest.fn();
    renderBar({ onClose });

    const close = screen.getByRole('button', { name: 'Close window' });
    close.focus();
    expect(close).toHaveFocus();

    fireEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

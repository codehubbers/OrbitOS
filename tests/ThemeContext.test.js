import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ThemeRegistry from '../src/themes/ThemeRegistry';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';

function ThemeContextProbe() {
  const { theme, currentTheme, switchTheme } = useTheme();
  const [switchResult, setSwitchResult] = useState('not-run');

  const handleInvalidSwitch = () => {
    setSwitchResult(String(switchTheme('unknown-theme-for-test')));
  };

  const handleValidSwitch = () => {
    setSwitchResult(String(switchTheme('nord')));
  };

  return (
    <div>
      <span data-testid="current-theme">{currentTheme}</span>
      <span data-testid="theme-object-id">{theme.id}</span>
      <span data-testid="switch-result">{switchResult}</span>
      <button type="button" onClick={handleInvalidSwitch}>
        Switch to invalid theme
      </button>
      <button type="button" onClick={handleValidSwitch}>
        Switch to Nord
      </button>
    </div>
  );
}

describe('ThemeContext', () => {
  beforeEach(() => {
    ThemeRegistry.setTheme('light');
  });

  afterEach(() => {
    cleanup();
    ThemeRegistry.setTheme('light');
  });

  test('does not update context state when an unknown theme ID is requested', () => {
    render(
      <ThemeProvider>
        <ThemeContextProbe />
      </ThemeProvider>,
    );

    fireEvent.click(
      screen.getByRole('button', { name: 'Switch to invalid theme' }),
    );

    expect(screen.getByTestId('switch-result').textContent).toBe('false');
    expect(screen.getByTestId('current-theme').textContent).toBe('light');
    expect(screen.getByTestId('theme-object-id').textContent).toBe('light');
    expect(ThemeRegistry.getCurrentTheme().id).toBe('light');
  });

  test('updates both registry and context state when a registered theme is selected', () => {
    render(
      <ThemeProvider>
        <ThemeContextProbe />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Nord' }));

    expect(screen.getByTestId('switch-result').textContent).toBe('true');
    expect(screen.getByTestId('current-theme').textContent).toBe('nord');
    expect(screen.getByTestId('theme-object-id').textContent).toBe('nord');
    expect(ThemeRegistry.getCurrentTheme().id).toBe('nord');
  });
});

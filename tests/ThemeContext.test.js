import React, { useState } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ThemeRegistry from '../src/themes/ThemeRegistry';
import {
  THEME_STORAGE_KEY,
  ThemeProvider,
  useTheme,
} from '../src/context/ThemeContext';

function ThemeContextProbe({ onPersist }) {
  const { theme, currentTheme, switchTheme, registerThemePersister } =
    useTheme();
  const [switchResult, setSwitchResult] = useState('not-run');

  React.useEffect(() => {
    if (onPersist) {
      registerThemePersister(onPersist);
    }
  }, [onPersist, registerThemePersister]);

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
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    window.localStorage.clear();
    ThemeRegistry.setTheme('light');
    document.documentElement.dataset.theme = '';
    document.documentElement.classList.remove('dark');
    window.matchMedia = jest.fn().mockReturnValue({ matches: false });
  });

  afterEach(() => {
    cleanup();
    window.localStorage.clear();
    ThemeRegistry.setTheme('light');
    window.matchMedia = originalMatchMedia;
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

  test('updates registry, context state, localStorage, html attrs, and persister on valid switch', () => {
    const onPersist = jest.fn();
    render(
      <ThemeProvider>
        <ThemeContextProbe onPersist={onPersist} />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Switch to Nord' }));

    expect(screen.getByTestId('switch-result').textContent).toBe('true');
    expect(screen.getByTestId('current-theme').textContent).toBe('nord');
    expect(screen.getByTestId('theme-object-id').textContent).toBe('nord');
    expect(ThemeRegistry.getCurrentTheme().id).toBe('nord');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('nord');
    expect(document.documentElement.dataset.theme).toBe('nord');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(onPersist).toHaveBeenCalledWith('nord');
  });

  test('restores saved theme from localStorage on mount', () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, 'dracula');

    render(
      <ThemeProvider>
        <ThemeContextProbe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('dracula');
    expect(document.documentElement.dataset.theme).toBe('dracula');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  test('falls back to prefers-color-scheme: dark when no theme is saved', () => {
    window.matchMedia = jest.fn().mockReturnValue({ matches: true });

    render(
      <ThemeProvider>
        <ThemeContextProbe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
  });

  test('handles blocked localStorage gracefully', () => {
    const getItemSpy = jest
      .spyOn(Storage.prototype, 'getItem')
      .mockImplementation(() => {
        throw new Error('SecurityError');
      });

    render(
      <ThemeProvider>
        <ThemeContextProbe />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme').textContent).toBe('light');
    getItemSpy.mockRestore();
  });
});

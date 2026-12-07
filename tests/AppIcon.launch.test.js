import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AppIcon from '@/components/AppIcon';
import { AppProvider, useApp } from '@/context/AppContext';
import { ContextMenuProvider } from '@/context/ContextMenuContext';

jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: jest.fn() }),
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: { app: { dropdown_bg: '', dropdown_item_hover: '', text: '' } },
  }),
}));

jest.mock('@/context/I18nContext', () => {
  const messages = jest.requireActual('@/locales/en.json');
  const t = (key) =>
    key.split('.').reduce((node, part) => node?.[part], messages) ?? key;
  return { useI18n: () => ({ t }) };
});

const app = { id: 'notes', name: 'Notes', icon: '📝' };

function Desktop() {
  const { state, dispatch } = useApp();
  return (
    <>
      <AppIcon
        app={app}
        cell={{ col: 0, row: 0 }}
        grid={{ cols: 2, rows: 2 }}
      />
      {state.openApps.map((window) => (
        <button
          key={window.id}
          hidden={window.isMinimized}
          onClick={() =>
            dispatch({ type: 'MINIMIZE_APP', payload: { appId: window.id } })
          }
        >
          Minimize {window.name}
        </button>
      ))}
    </>
  );
}

const renderDesktop = () =>
  render(
    <AppProvider>
      <ContextMenuProvider>
        <Desktop />
      </ContextMenuProvider>
    </AppProvider>,
  );

const openIconMenu = () =>
  fireEvent.contextMenu(screen.getByTestId('desktop-icon-notes'), {
    clientX: 20,
    clientY: 20,
  });

test('double-clicking the desktop icon launches and restores the same window', () => {
  jest.useFakeTimers();
  try {
    renderDesktop();

    const icon = screen.getByTestId('desktop-icon-notes');
    const openFromDesktop = () => {
      fireEvent.click(icon);
      fireEvent.click(icon);
      act(() => jest.runOnlyPendingTimers());
    };

    fireEvent.click(icon);
    act(() => jest.runOnlyPendingTimers());
    expect(screen.queryByRole('button', { name: 'Minimize Notes' })).toBeNull();

    openFromDesktop();
    const minimize = screen.getByRole('button', { name: 'Minimize Notes' });
    fireEvent.click(minimize);
    expect(minimize).not.toBeVisible();

    openFromDesktop();
    expect(screen.getByRole('button', { name: 'Minimize Notes' })).toBe(
      minimize,
    );
    expect(minimize).toBeVisible();
  } finally {
    jest.useRealTimers();
  }
});

describe('desktop icon context menu (#94)', () => {
  it('opens the app from the menu; Close is disabled until it is open', () => {
    renderDesktop();

    openIconMenu();
    expect(screen.getByRole('menu', { name: 'Notes' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Close' })).toBeDisabled();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Open' }));
    expect(
      screen.getByRole('button', { name: 'Minimize Notes' }),
    ).toBeInTheDocument();
  });

  it('closes an open app from the menu', () => {
    renderDesktop();
    openIconMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Open' }));

    openIconMenu();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Close' }));

    expect(screen.queryByRole('button', { name: 'Minimize Notes' })).toBeNull();
  });

  it('is reachable from the keyboard: Enter opens the app', () => {
    renderDesktop();
    const icon = screen.getByTestId('desktop-icon-notes');

    icon.focus();
    expect(icon).toHaveFocus();
    fireEvent.keyDown(icon, { key: 'Enter' });

    expect(
      screen.getByRole('button', { name: 'Minimize Notes' }),
    ).toBeInTheDocument();
  });

  it('is announced as a button named after the app and opens on Space', () => {
    renderDesktop();
    const icon = screen.getByTestId('desktop-icon-notes');

    expect(icon).toHaveAttribute('role', 'button');
    expect(icon).toHaveAccessibleName('Notes');

    const notCancelled = fireEvent.keyDown(icon, { key: ' ' });

    expect(notCancelled).toBe(false); // no page scroll
    expect(
      screen.getByRole('button', { name: 'Minimize Notes' }),
    ).toBeInTheDocument();
  });
});

import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import AppIcon from '@/components/AppIcon';
import { AppProvider, useApp } from '@/context/AppContext';

jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: jest.fn() }),
}));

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

test('double-clicking the desktop icon launches and restores the same window', () => {
  jest.useFakeTimers();
  try {
    render(
      <AppProvider>
        <Desktop />
      </AppProvider>,
    );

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

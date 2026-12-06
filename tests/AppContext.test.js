import { act, renderHook } from '@testing-library/react';
import { AppProvider, useApp } from '@/context/AppContext';

test('activating a minimized app restores and focuses its existing window', () => {
  const app = { id: 'notes', name: 'Notes' };
  const { result } = renderHook(() => useApp(), { wrapper: AppProvider });

  act(() => {
    result.current.dispatch({ type: 'OPEN_APP', payload: app });
    result.current.dispatch({
      type: 'MINIMIZE_APP',
      payload: { appId: app.id },
    });
  });

  expect(result.current.state.openApps[0].isMinimized).toBe(true);
  expect(result.current.state.activeApp).toBeNull();
  const { nextZIndex } = result.current.state;

  act(() => {
    result.current.dispatch({ type: 'SET_ACTIVE_APP', payload: app.id });
  });

  expect(result.current.state.openApps).toEqual([
    expect.objectContaining({ ...app, isMinimized: false, zIndex: nextZIndex }),
  ]);
  expect(result.current.state.activeApp).toBe(app.id);
});

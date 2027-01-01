import { render, screen, fireEvent } from '@testing-library/react';
import appComponents from '@/components/appComponents';
import AppRegistry from '@/system/services/AppRegistry';
import TabManager from '@/components/TabManager';

const mockDispatch = jest.fn();
let mockState;
jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ state: mockState, dispatch: mockDispatch }),
}));
jest.mock('@/pages/apps/todo', () => ({
  __esModule: true,
  default: () => <p>to-do app</p>,
}));

it('has a component for every registered app', () => {
  for (const app of AppRegistry.getAllApps()) {
    expect([app.id, typeof appComponents[app.component]]).toEqual([
      app.id,
      'function',
    ]);
  }
});

it('gives every app its own process id', () => {
  const ids = AppRegistry.getAllApps().map((app) => app.processId);
  expect(ids.every(Boolean)).toBe(true);
  expect(new Set(ids).size).toBe(ids.length);
});

describe('TabManager', () => {
  beforeEach(() => {
    mockDispatch.mockClear();
    mockState = {
      windowGroups: [
        {
          id: 'g',
          tabGroupId: 't',
          windows: ['todo', 'x'],
          activeWindow: null,
        },
      ],
      openApps: [
        { id: 'todo', name: 'To-Do', component: 'todo', icon: '/icons/t.svg' },
        { id: 'x', name: 'Other', component: 'calculator', icon: '🧮' },
      ],
    };
  });

  it('shows apps that only opened in windows before', () => {
    const { container } = render(<TabManager groupId="g" />);
    expect(screen.getByText('to-do app')).toBeInTheDocument();
    expect(container.querySelector('img')).toHaveAttribute(
      'src',
      '/icons/t.svg',
    );
    expect(container.querySelector('button button')).toBeNull();
  });

  it('removes a tab without switching to it', () => {
    render(<TabManager groupId="g" />);
    fireEvent.click(
      screen.getByRole('button', { name: 'Remove Other from this group' }),
    );
    expect(mockDispatch).toHaveBeenCalledTimes(1);
    expect(mockDispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'REMOVE_WINDOW_FROM_GROUP' }),
    );
  });
});

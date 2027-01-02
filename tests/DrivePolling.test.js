// #176: the File Manager should not poll /api/files/gdrive while that route
// is unavailable, which only produces repeated 404s.
import { act, render } from '@testing-library/react';
import FileManagerApp from '@/pages/apps/filemanager';

const mockSyncFiles = jest.fn();
let mockDriveState;

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        bg: 'bg',
        text: 'text',
        button: 'button',
        button_subtle_hover: 'hover',
        table: 'table',
      },
    },
  }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ state: { openApps: [] }, dispatch: jest.fn() }),
}));

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'u1' } }),
}));

jest.mock('@/context/DriveContext', () => ({
  useDrive: () => mockDriveState,
}));

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => ({ t: (key) => key }),
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers();
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: true, json: async () => ({ files: [] }) }),
  );
});

afterEach(() => {
  jest.useRealTimers();
});

it('does not poll the Drive route when it is unavailable', () => {
  mockDriveState = {
    isConnected: true,
    isDriveFilesAvailable: false,
    files: [],
    isLoading: false,
    syncFiles: mockSyncFiles,
    connectToDrive: jest.fn(),
  };

  render(<FileManagerApp />);
  act(() => {
    jest.advanceTimersByTime(30000);
  });

  expect(mockSyncFiles).not.toHaveBeenCalled();
});

it('polls the Drive route once it is available', () => {
  mockDriveState = {
    isConnected: true,
    isDriveFilesAvailable: true,
    files: [],
    isLoading: false,
    syncFiles: mockSyncFiles,
    connectToDrive: jest.fn(),
  };

  render(<FileManagerApp />);
  act(() => {
    jest.advanceTimersByTime(30000);
  });

  expect(mockSyncFiles).toHaveBeenCalledTimes(3);
});

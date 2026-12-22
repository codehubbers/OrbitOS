/**
 * @fileoverview Tests for #110 Notes collaborative cursors, typing indicator,
 * and throttled cursor/typing emission.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ThemeProvider } from '@/context/ThemeContext';
import Notes from '@/pages/apps/notes';

const mockListeners = {};
const mockLocalSocket = {
  on: jest.fn((ev, cb) => {
    mockListeners[ev] = cb;
  }),
  off: jest.fn((ev) => {
    delete mockListeners[ev];
  }),
  emit: jest.fn(),
};

const mockJoinDocument = jest.fn();
const mockLeaveDocument = jest.fn();
const mockSendDocumentChange = jest.fn();
const mockSendUserActivity = jest.fn();

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: jest.fn() }),
}));
jest.mock('@/context/DriveContext', () => ({
  useDrive: () => ({ isConnected: false, files: [], isLoading: false }),
}));
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: jest.fn() }),
}));
jest.mock('@/context/CollaborationContext', () => ({
  useCollaboration: () => ({
    socket: mockLocalSocket,
    currentUserId: 'user-1',
    activeUsers: [],
    presence: {
      'user-1': {
        userId: 'user-1',
        displayName: 'Alice',
        color: '#2563eb',
        position: { cursorPosition: 0 },
      },
      'user-2': {
        userId: 'user-2',
        displayName: 'Bob',
        color: '#db2777',
        isTyping: true,
        position: { cursorPosition: 4 },
      },
    },
    joinDocument: mockJoinDocument,
    leaveDocument: mockLeaveDocument,
    sendDocumentChange: mockSendDocumentChange,
    sendUserActivity: mockSendUserActivity,
  }),
}));

describe('Notes collaborative cursors (#110)', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.clearAllMocks();
    global.fetch = jest.fn(() =>
      Promise.resolve({ ok: true, json: () => Promise.resolve({ files: [] }) }),
    );
  });

  afterEach(() => {
    delete global.fetch;
  });

  it('renders remote cursors with user name and emits throttled cursor updates', async () => {
    render(
      <ThemeProvider>
        <Notes documentId="507f1f77bcf86cd799439011" />
      </ThemeProvider>,
    );

    await waitFor(() => {
      expect(mockJoinDocument).toHaveBeenCalledWith('507f1f77bcf86cd799439011');
    });

    // Remote cursor is rendered for Bob, not for Alice (self)
    expect(screen.getByTestId('remote-cursor-user-2')).toHaveTextContent('Bob');
    expect(screen.queryByTestId('remote-cursor-user-1')).toBeNull();
    expect(screen.getByTestId('typing-indicator')).toHaveTextContent(
      'Bob is typing…',
    );

    const textarea = screen.getByPlaceholderText('Start typing...');
    fireEvent.change(textarea, { target: { value: 'hello' } });
    expect(mockSendDocumentChange).toHaveBeenCalled();
    expect(mockSendUserActivity).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439011',
      'typing',
      expect.objectContaining({ cursorPosition: expect.any(Number) }),
    );
  });
});

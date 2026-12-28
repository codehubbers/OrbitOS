/**
 * @fileoverview Tests for #110 CollaborationProvider presence/typing lifecycle,
 * CollaborationToolbar UI, and Notes live cursors & throttled activity.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { ThemeProvider } from '@/context/ThemeContext';
import {
  CollaborationProvider,
  useCollaboration,
} from '@/context/CollaborationContext';
import CollaborationToolbar from '@/components/collaboration/CollaborationToolbar';
import { PRESENCE_TTL_MS, TYPING_TIMEOUT_MS } from '@/lib/collaboration';

const socketListeners = {};
const mockSocket = {
  on: jest.fn((event, cb) => {
    socketListeners[event] = cb;
  }),
  off: jest.fn((event) => {
    delete socketListeners[event];
  }),
  emit: jest.fn(),
  disconnect: jest.fn(),
};

jest.mock('socket.io-client', () => ({
  __esModule: true,
  default: jest.fn(() => mockSocket),
}));

const mockAuth = {
  isAuthenticated: true,
  user: { _id: 'user-1', displayName: 'Alice', username: 'alice' },
};
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuth,
}));

const mockShowNotification = jest.fn();
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: mockShowNotification }),
}));

function PresenceProbe() {
  const { presence, activeUsers, currentUserId, joinDocument } =
    useCollaboration();
  return (
    <div>
      <button onClick={() => joinDocument('507f1f77bcf86cd799439011')}>
        Join
      </button>
      <div data-testid="self-id">{currentUserId}</div>
      <div data-testid="count">{activeUsers.length}</div>
      <div data-testid="alice-typing">
        {String(Boolean(presence['user-2']?.isTyping))}
      </div>
    </div>
  );
}

describe('CollaborationProvider presence & typing lifecycle (#110)', () => {
  beforeEach(() => {
    Object.keys(socketListeners).forEach((k) => delete socketListeners[k]);
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('tracks room-presence, user-joined, debounced typing timeout, and user-left', () => {
    render(
      <CollaborationProvider>
        <PresenceProbe />
      </CollaborationProvider>,
    );

    expect(screen.getByTestId('self-id')).toHaveTextContent('user-1');

    act(() => {
      socketListeners['room-presence']({
        documentId: '507f1f77bcf86cd799439011',
        users: [{ userId: 'user-1', displayName: 'Alice' }],
      });
    });
    expect(screen.getByTestId('count')).toHaveTextContent('1');

    act(() => {
      socketListeners['user-joined']({
        userId: 'user-2',
        displayName: 'Bob',
      });
    });
    expect(screen.getByTestId('count')).toHaveTextContent('2');
    expect(mockShowNotification).toHaveBeenCalledWith(
      'Bob joined the document',
      'info',
    );

    act(() => {
      socketListeners['user-active']({
        userId: 'user-2',
        displayName: 'Bob',
        activity: 'typing',
        position: { cursorPosition: 3 },
      });
    });
    expect(screen.getByTestId('alice-typing')).toHaveTextContent('true');

    // Typing flag clears automatically after TYPING_TIMEOUT_MS
    act(() => {
      jest.advanceTimersByTime(TYPING_TIMEOUT_MS + 50);
    });
    expect(screen.getByTestId('alice-typing')).toHaveTextContent('false');

    // Leaving removes presence and notifies
    act(() => {
      socketListeners['user-left']({
        userId: 'user-2',
        displayName: 'Bob',
      });
    });
    expect(screen.getByTestId('count')).toHaveTextContent('1');
    expect(mockShowNotification).toHaveBeenCalledWith(
      'Bob left the document',
      'info',
    );
  });

  it('clears stale presence within 30s even without a user-left event', () => {
    render(
      <CollaborationProvider>
        <PresenceProbe />
      </CollaborationProvider>,
    );

    act(() => {
      socketListeners['user-joined']({
        userId: 'user-2',
        displayName: 'Bob',
      });
    });
    expect(screen.getByTestId('count')).toHaveTextContent('1');

    act(() => {
      jest.advanceTimersByTime(PRESENCE_TTL_MS + 5000);
    });
    expect(screen.getByTestId('count')).toHaveTextContent('0');
  });
});

describe('CollaborationToolbar (#110)', () => {
  it('renders collaborator avatars, display names, and typing indicator', () => {
    const presence = {
      'user-1': {
        userId: 'user-1',
        displayName: 'Alice',
        color: '#2563eb',
        isTyping: false,
        lastSeen: new Date(),
      },
      'user-2': {
        userId: 'user-2',
        displayName: 'Bob',
        color: '#db2777',
        isTyping: true,
        lastSeen: new Date(),
      },
    };

    render(
      <ThemeProvider>
        <CollaborationToolbar
          presence={presence}
          currentUserId="user-1"
          documentId="507f1f77bcf86cd799439011"
          onShare={jest.fn()}
        />
      </ThemeProvider>,
    );

    expect(screen.getByText('Alice (you)')).toBeInTheDocument();
    expect(screen.getByText('Bob')).toBeInTheDocument();
    expect(screen.getByTestId('typing-indicator')).toHaveTextContent(
      'Bob is typing…',
    );
  });

  it('submits share dialog with email and permission', () => {
    const onShare = jest.fn();
    render(
      <ThemeProvider>
        <CollaborationToolbar
          presence={{}}
          documentId="507f1f77bcf86cd799439011"
          onShare={onShare}
        />
      </ThemeProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Share' }));
    fireEvent.change(screen.getByLabelText('Collaborator email'), {
      target: { value: 'bob@example.com' },
    });
    fireEvent.change(screen.getByLabelText('Permission level'), {
      target: { value: 'edit' },
    });
    const shareButtons = screen.getAllByRole('button', { name: 'Share' });
    fireEvent.click(shareButtons[shareButtons.length - 1]);

    expect(onShare).toHaveBeenCalledWith('bob@example.com', 'edit');
  });
});

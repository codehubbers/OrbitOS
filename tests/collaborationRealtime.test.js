/**
 * @fileoverview Tests for #110 real-time collaboration helpers and Socket.IO
 * room authorization, presence tracking, activity broadcast, and disconnect cleanup.
 */
import {
  CURSOR_THROTTLE_MS,
  PRESENCE_TTL_MS,
  canEditDocument,
  canViewDocument,
  createThrottle,
  formatTypingUsers,
  getTextareaCaretCoordinates,
  getUserColor,
  getUserDisplayName,
  getUserInitials,
  isValidDocumentId,
  pruneStalePresence,
  sanitizeActivityPayload,
} from '@/lib/collaboration';
import socketHandler from '@/pages/api/socket/io';
import Document from '@/models/Document';

const mockConnectionHandlers = [];
jest.mock('socket.io', () => ({
  Server: jest.fn(() => ({
    use: jest.fn(),
    on: (event, fn) => {
      if (event === 'connection') mockConnectionHandlers.push(fn);
    },
  })),
}));

jest.mock('@/lib/mongodb', () => ({
  __esModule: true,
  default: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('@/lib/auth', () => ({
  verifyToken: jest.fn(),
}));

jest.mock('@/models/Document', () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
  },
}));

function createMockSocket({ id, userId, username, displayName, avatar }) {
  const handlers = {};
  const roomEmits = [];
  const selfEmits = [];
  const joinedRooms = new Set();

  return {
    id,
    userId,
    user: { userId, username, displayName, avatar },
    handshake: { headers: {}, auth: {}, address: '127.0.0.1' },
    on: (event, fn) => {
      handlers[event] = fn;
    },
    emit: (event, payload) => {
      selfEmits.push({ event, payload });
    },
    join: (room) => {
      joinedRooms.add(room);
    },
    leave: (room) => {
      joinedRooms.delete(room);
    },
    to: (room) => ({
      emit: (event, payload) => {
        roomEmits.push({ room, event, payload });
      },
    }),
    _trigger: (event, ...args) => handlers[event]?.(...args),
    _selfEmits: selfEmits,
    _roomEmits: roomEmits,
    _joinedRooms: joinedRooms,
  };
}

describe('collaboration helpers (#110)', () => {
  it('validates 24-hex ObjectId document IDs', () => {
    expect(isValidDocumentId('507f1f77bcf86cd799439011')).toBe(true);
    expect(isValidDocumentId('bad-id')).toBe(false);
    expect(isValidDocumentId(null)).toBe(false);
  });

  it('enforces view and edit permissions across owners, collaborators, and public docs', () => {
    const doc = {
      owner: 'owner-1',
      collaborators: [
        { user: 'viewer-1', permission: 'view' },
        { user: 'editor-1', permission: 'edit' },
      ],
      permissions: { public: false },
    };

    expect(canViewDocument(doc, 'owner-1')).toBe(true);
    expect(canViewDocument(doc, 'viewer-1')).toBe(true);
    expect(canViewDocument(doc, 'stranger')).toBe(false);
    expect(
      canViewDocument({ ...doc, permissions: { public: true } }, 'stranger'),
    ).toBe(true);

    expect(canEditDocument(doc, 'owner-1')).toBe(true);
    expect(canEditDocument(doc, 'editor-1')).toBe(true);
    expect(canEditDocument(doc, 'viewer-1')).toBe(false);
    expect(canEditDocument(doc, 'stranger')).toBe(false);
  });

  it('derives deterministic colors, display names, and initials', () => {
    expect(getUserColor('user-a')).toBe(getUserColor('user-a'));
    expect(getUserDisplayName({ displayName: 'Alice', username: 'ali' })).toBe(
      'Alice',
    );
    expect(getUserDisplayName({ username: 'ali' })).toBe('ali');
    expect(getUserInitials('Alice Bob')).toBe('AB');
    expect(getUserInitials('Alice')).toBe('AL');
  });

  it('sanitizes activity payloads and formats typing summaries', () => {
    expect(
      sanitizeActivityPayload({
        activity: 'typing',
        position: { index: 4.8, length: -2, cursorPosition: 4 },
      }),
    ).toEqual({
      activity: 'typing',
      position: { cursorPosition: 4, index: 4, length: 0 },
    });

    const users = [
      { userId: '1', displayName: 'Alice', isTyping: true },
      { userId: '2', displayName: 'Bob', isTyping: true },
      { userId: '3', displayName: 'Carol', isTyping: true },
      { userId: '4', displayName: 'Dave', isTyping: false },
    ];
    expect(formatTypingUsers(users, '4')).toBe(
      'Alice, Bob, and 1 other are typing…',
    );
    expect(formatTypingUsers(users.slice(0, 2), '4')).toBe(
      'Alice and Bob are typing…',
    );
    expect(formatTypingUsers(users.slice(0, 1), '4')).toBe('Alice is typing…');
    expect(formatTypingUsers(users.slice(0, 1), '1')).toBe('');
  });

  it('prunes presence entries older than 30 seconds', () => {
    const now = 100000;
    const presence = {
      fresh: { userId: 'fresh', lastSeen: new Date(now - 5000) },
      stale: {
        userId: 'stale',
        lastSeen: new Date(now - PRESENCE_TTL_MS - 1),
      },
    };
    const pruned = pruneStalePresence(presence, now, PRESENCE_TTL_MS);
    expect(Object.keys(pruned)).toEqual(['fresh']);
  });

  it('throttles rapid cursor emissions to ~50ms while preserving the final position', () => {
    jest.useFakeTimers();
    try {
      const spy = jest.fn();
      const throttled = createThrottle(spy, CURSOR_THROTTLE_MS);

      throttled(1);
      throttled(2);
      throttled(3);
      expect(spy).toHaveBeenCalledTimes(1);
      expect(spy).toHaveBeenLastCalledWith(1);

      jest.advanceTimersByTime(CURSOR_THROTTLE_MS);
      expect(spy).toHaveBeenCalledTimes(2);
      expect(spy).toHaveBeenLastCalledWith(3);
    } finally {
      jest.useRealTimers();
    }
  });

  it('computes fallback textarea caret coordinates across lines', () => {
    const fakeTextarea = {
      value: 'hello\nworld',
      clientWidth: 0,
      scrollTop: 0,
      scrollLeft: 0,
    };
    const coords = getTextareaCaretCoordinates(fakeTextarea, 8);
    expect(coords.top).toBeGreaterThan(20);
    expect(coords.left).toBeGreaterThan(12);
    expect(coords.height).toBeGreaterThan(0);
  });
});

describe('/api/socket/io collaboration events (#110)', () => {
  const DOC_ID = '507f1f77bcf86cd799439011';

  let onConnection;

  beforeEach(() => {
    mockConnectionHandlers.length = 0;
    jest.clearAllMocks();
    const res = { socket: { server: {} }, end: jest.fn() };
    socketHandler({}, res);
    onConnection = mockConnectionHandlers[0];
  });

  it('denies join-document when user lacks document access', async () => {
    Document.findById.mockResolvedValue({
      _id: DOC_ID,
      owner: 'owner-1',
      collaborators: [],
      permissions: { public: false },
      content: [],
      version: 1,
    });

    const socket = createMockSocket({
      id: 'sock-1',
      userId: 'stranger-1',
      username: 'stranger',
      displayName: 'Stranger',
    });
    onConnection(socket);

    const ack = jest.fn();
    await socket._trigger('join-document', DOC_ID, ack);

    expect(socket._joinedRooms.has(DOC_ID)).toBe(false);
    expect(socket._selfEmits).toContainEqual({
      event: 'collaboration-error',
      payload: {
        code: 'FORBIDDEN',
        message: 'Access denied',
        documentId: DOC_ID,
      },
    });
    expect(ack).toHaveBeenCalledWith({ ok: false, error: 'Access denied' });
  });

  it('blocks document-change for view-only collaborators', async () => {
    Document.findById.mockResolvedValue({
      _id: DOC_ID,
      owner: 'owner-1',
      collaborators: [{ user: 'viewer-1', permission: 'view' }],
      permissions: { public: false },
      content: [{ insert: 'hi' }],
      version: 1,
    });

    const socket = createMockSocket({
      id: 'sock-v',
      userId: 'viewer-1',
      username: 'viewer',
      displayName: 'Viewer',
    });
    onConnection(socket);

    await socket._trigger('join-document', DOC_ID);
    await socket._trigger('document-change', {
      documentId: DOC_ID,
      delta: [{ insert: '!' }],
      version: 1,
    });

    expect(Document.findByIdAndUpdate).not.toHaveBeenCalled();
    expect(socket._selfEmits).toContainEqual({
      event: 'collaboration-error',
      payload: {
        code: 'FORBIDDEN',
        message: 'Edit permission required',
        documentId: DOC_ID,
      },
    });
  });

  it('broadcasts presence, typing/cursor activity, and cleans up on disconnect', async () => {
    Document.findById.mockResolvedValue({
      _id: DOC_ID,
      owner: 'user-1',
      collaborators: [{ user: 'user-2', permission: 'edit' }],
      permissions: { public: false },
      content: [{ insert: 'Hello' }],
      version: 2,
    });

    const s1 = createMockSocket({
      id: 'sock-1',
      userId: 'user-1',
      username: 'alice',
      displayName: 'Alice',
      avatar: '/a.png',
    });
    const s2 = createMockSocket({
      id: 'sock-2',
      userId: 'user-2',
      username: 'bob',
      displayName: 'Bob',
      avatar: null,
    });

    onConnection(s1);
    onConnection(s2);

    await s1._trigger('join-document', DOC_ID);
    await s2._trigger('join-document', DOC_ID);

    // s2 receives existing room presence containing both Alice and Bob
    const roomPresence = s2._selfEmits.find((e) => e.event === 'room-presence');
    expect(roomPresence.payload.users.map((u) => u.userId)).toEqual([
      'user-1',
      'user-2',
    ]);

    // Activity broadcast includes typing flag, displayName, and color
    s1._trigger('user-activity', {
      documentId: DOC_ID,
      activity: 'typing',
      position: { cursorPosition: 5, index: 5, length: 0 },
    });
    expect(s1._roomEmits).toContainEqual(
      expect.objectContaining({
        room: DOC_ID,
        event: 'user-active',
        payload: expect.objectContaining({
          userId: 'user-1',
          displayName: 'Alice',
          activity: 'typing',
          isTyping: true,
          position: { cursorPosition: 5, index: 5, length: 0 },
        }),
      }),
    );

    // Disconnect s1 emits user-left and updates active-users
    s1._trigger('disconnect');
    expect(s1._roomEmits).toContainEqual(
      expect.objectContaining({
        room: DOC_ID,
        event: 'user-left',
        payload: expect.objectContaining({
          documentId: DOC_ID,
          userId: 'user-1',
          displayName: 'Alice',
        }),
      }),
    );
  });

  it('keeps user present until their last tab disconnects', async () => {
    Document.findById.mockResolvedValue({
      _id: DOC_ID,
      owner: 'user-1',
      collaborators: [],
      permissions: { public: false },
      content: [],
      version: 0,
    });

    const tab1 = createMockSocket({
      id: 'tab-1',
      userId: 'user-1',
      displayName: 'Alice',
    });
    const tab2 = createMockSocket({
      id: 'tab-2',
      userId: 'user-1',
      displayName: 'Alice',
    });
    onConnection(tab1);
    onConnection(tab2);

    await tab1._trigger('join-document', DOC_ID);
    await tab2._trigger('join-document', DOC_ID);

    tab1._trigger('disconnect');
    expect(tab1._roomEmits.filter((e) => e.event === 'user-left')).toHaveLength(
      0,
    );

    tab2._trigger('disconnect');
    expect(tab2._roomEmits.filter((e) => e.event === 'user-left')).toHaveLength(
      1,
    );
  });
});

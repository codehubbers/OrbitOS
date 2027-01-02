const mockIo = { use: jest.fn(), on: jest.fn() };

jest.mock('socket.io', () => ({
  Server: jest.fn(() => mockIo),
}));
jest.mock('@/lib/mongodb', () => ({
  __esModule: true,
  default: jest.fn(async () => {}),
}));
jest.mock('@/lib/auth', () => ({ verifyToken: jest.fn() }));
jest.mock('@/models/Document', () => ({
  __esModule: true,
  default: { findById: jest.fn(), findOneAndUpdate: jest.fn() },
}));

import socketHandler from '@/pages/api/socket/io';
import Document from '@/models/Document';
import { verifyToken } from '@/lib/auth';

const createSocket = () => {
  const handlers = {};
  const socket = {
    userId: 'user-id',
    rooms: new Set(['socket-id']),
    on: jest.fn((event, handler) => {
      handlers[event] = handler;
    }),
    emit: jest.fn(),
    join: jest.fn(async (room) => socket.rooms.add(room)),
    to: jest.fn(() => ({ emit: jest.fn() })),
  };
  return { socket, handlers };
};

const setupSocket = () => {
  mockIo.use.mockClear();
  mockIo.on.mockClear();
  const server = {};
  const res = { socket: { server }, end: jest.fn() };
  socketHandler({}, res);

  const connection = mockIo.on.mock.calls.find(
    ([event]) => event === 'connection',
  )[1];
  const client = createSocket();
  connection(client.socket);
  return client;
};

describe('Socket.IO document permissions', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    verifyToken.mockResolvedValue({ _id: 'user-id' });
  });

  it('does not join or disclose a document without view permission', async () => {
    const client = setupSocket();
    Document.findById.mockResolvedValue({
      _id: '0123456789abcdef01234567',
      owner: 'someone-else',
      collaborators: [],
      permissions: { public: false },
    });

    await client.handlers['join-document']('0123456789abcdef01234567');

    expect(client.socket.join).not.toHaveBeenCalled();
    expect(client.socket.emit).toHaveBeenCalledWith('document-error', {
      error: 'Document not found or access denied',
    });
    expect(client.socket.emit).not.toHaveBeenCalledWith(
      'document-state',
      expect.anything(),
    );
  });

  it('does not accept edits from a view-only collaborator', async () => {
    const client = setupSocket();
    const documentId = '0123456789abcdef01234567';
    client.socket.rooms.add(documentId);
    Document.findById.mockResolvedValue({
      _id: documentId,
      owner: 'someone-else',
      collaborators: [{ user: 'user-id', permission: 'view' }],
      permissions: { public: false },
    });

    await client.handlers['document-change']({
      documentId,
      delta: { ops: [{ insert: 'changed' }] },
      version: 100,
    });

    expect(Document.findOneAndUpdate).not.toHaveBeenCalled();
    expect(client.socket.emit).toHaveBeenCalledWith('document-error', {
      error: 'Document not found or access denied',
    });
  });
});

/**
 * @fileoverview Tests for #175: Socket.IO HttpOnly cookie authentication and
 * CollaborationContext gating on isAuthenticated.
 */
import { render } from '@testing-library/react';
import { CollaborationProvider } from '@/context/CollaborationContext';
import socketHandler from '@/pages/api/socket/io';

const mockSocket = {
  on: jest.fn(),
  off: jest.fn(),
  emit: jest.fn(),
  disconnect: jest.fn(),
};
const mockIoClient = jest.fn(() => mockSocket);

jest.mock('socket.io-client', () => ({
  __esModule: true,
  default: (...args) => mockIoClient(...args),
}));

const mockAuthState = { isAuthenticated: false };
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => mockAuthState,
}));

const mockShowNotification = jest.fn();
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: mockShowNotification }),
}));

const mockUseMiddlewares = [];
const mockConnectionHandlers = [];
jest.mock('socket.io', () => ({
  Server: jest.fn(() => ({
    use: (fn) => mockUseMiddlewares.push(fn),
    on: (event, fn) => {
      if (event === 'connection') mockConnectionHandlers.push(fn);
    },
  })),
}));

const mockDbConnect = jest.fn().mockResolvedValue(undefined);
jest.mock('@/lib/mongodb', () => ({
  __esModule: true,
  default: (...args) => mockDbConnect(...args),
}));

const mockVerifyToken = jest.fn();
jest.mock('@/lib/auth', () => ({
  verifyToken: (...args) => mockVerifyToken(...args),
}));

jest.mock('@/models/Document', () => ({
  __esModule: true,
  default: {
    findById: jest.fn(),
    findByIdAndUpdate: jest.fn(),
  },
}));

describe('CollaborationProvider socket gating & credentials (#175)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('does not connect when unauthenticated', () => {
    mockAuthState.isAuthenticated = false;
    render(
      <CollaborationProvider>
        <div />
      </CollaborationProvider>,
    );
    expect(mockIoClient).not.toHaveBeenCalled();
  });

  it('connects with withCredentials: true when authenticated', () => {
    mockAuthState.isAuthenticated = true;
    render(
      <CollaborationProvider>
        <div />
      </CollaborationProvider>,
    );
    expect(mockIoClient).toHaveBeenCalledWith({
      path: '/api/socket/io',
      withCredentials: true,
    });
  });
});

describe('/api/socket/io cookie handshake (#175)', () => {
  beforeEach(() => {
    mockUseMiddlewares.length = 0;
    mockConnectionHandlers.length = 0;
    jest.clearAllMocks();
  });

  it('parses HttpOnly token cookie onto req.cookies without Bearer undefined', async () => {
    const res = {
      socket: { server: {} },
      end: jest.fn(),
    };
    socketHandler({}, res);
    expect(mockUseMiddlewares).toHaveLength(1);

    mockVerifyToken.mockResolvedValue({ id: 'user-123' });
    const socket = {
      handshake: {
        headers: { cookie: 'token=cookie-jwt-value; other=1' },
        auth: {},
        address: '127.0.0.1',
      },
    };
    const next = jest.fn();

    await mockUseMiddlewares[0](socket, next);

    expect(mockDbConnect).toHaveBeenCalledTimes(1);
    expect(mockVerifyToken).toHaveBeenCalledWith({
      headers: { cookie: 'token=cookie-jwt-value; other=1' },
      cookies: { token: 'cookie-jwt-value', other: '1' },
      socket: { remoteAddress: '127.0.0.1' },
    });
    expect(socket.userId).toBe('user-123');
    expect(next).toHaveBeenCalledWith();
  });

  it('rejects unauthenticated handshakes with Unauthorized', async () => {
    const res = {
      socket: { server: {} },
      end: jest.fn(),
    };
    socketHandler({}, res);

    mockVerifyToken.mockRejectedValue(new Error('No token provided'));
    const socket = {
      handshake: {
        headers: {},
        auth: {},
        address: '127.0.0.1',
      },
    };
    const next = jest.fn();

    await mockUseMiddlewares[0](socket, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(next.mock.calls[0][0]).toBeInstanceOf(Error);
    expect(next.mock.calls[0][0].message).toBe('Unauthorized');
  });
});

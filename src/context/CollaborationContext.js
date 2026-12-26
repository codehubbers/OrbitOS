import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
} from 'react';
import { useAuth } from '@/context/AuthContext';
import { useNotification } from '@/system/services/NotificationRegistry';
import io from 'socket.io-client';
import {
  PRESENCE_TTL_MS,
  TYPING_TIMEOUT_MS,
  getUserColor,
  getUserDisplayName,
  pruneStalePresence,
} from '@/lib/collaboration';

const CollaborationContext = createContext();

const initialState = {
  socket: null,
  currentDocumentId: null,
  activeUsers: [],
  documentContent: null,
  presence: {},
  collaborationError: null,
};

const normalizePresenceEntry = (data, existing = {}) => {
  const userId = String(data.userId);
  const isTyping =
    typeof data.isTyping === 'boolean'
      ? data.isTyping
      : data.activity === 'typing';

  return {
    ...existing,
    ...data,
    userId,
    displayName: getUserDisplayName({ ...existing, ...data, userId }),
    color: data.color || existing.color || getUserColor(userId),
    isTyping,
    position:
      data.position !== undefined ? data.position : (existing.position ?? null),
    lastSeen: data.lastSeen ? new Date(data.lastSeen) : new Date(),
  };
};

const buildPresenceMap = (users = []) => {
  const map = {};
  for (const user of users) {
    if (!user?.userId) continue;
    const entry = normalizePresenceEntry(user);
    map[entry.userId] = entry;
  }
  return map;
};

const collaborationReducer = (state, action) => {
  switch (action.type) {
    case 'SET_SOCKET':
      if (state.socket === action.payload) return state;
      return { ...state, socket: action.payload };
    case 'SET_CURRENT_DOCUMENT':
      return {
        ...state,
        currentDocumentId: action.payload,
        collaborationError: null,
      };
    case 'SET_ACTIVE_USERS':
      return { ...state, activeUsers: action.payload };
    case 'SET_DOCUMENT_CONTENT':
      return { ...state, documentContent: action.payload };
    case 'SET_ROOM_PRESENCE': {
      const users = action.payload || [];
      return {
        ...state,
        activeUsers: users,
        presence: buildPresenceMap(users),
      };
    }
    case 'UPDATE_PRESENCE': {
      if (!action.payload?.userId) return state;
      const userId = String(action.payload.userId);
      const updated = normalizePresenceEntry(
        action.payload,
        state.presence[userId],
      );
      const nextPresence = {
        ...state.presence,
        [userId]: updated,
      };
      return {
        ...state,
        presence: nextPresence,
        activeUsers: Object.values(nextPresence),
      };
    }
    case 'REMOVE_PRESENCE': {
      const userId = String(action.payload || '');
      if (!userId || !state.presence[userId]) return state;
      const nextPresence = { ...state.presence };
      delete nextPresence[userId];
      return {
        ...state,
        presence: nextPresence,
        activeUsers: Object.values(nextPresence),
      };
    }
    case 'CLEAR_TYPING': {
      const userId = String(action.payload || '');
      const existing = state.presence[userId];
      if (!existing || !existing.isTyping) return state;
      const nextPresence = {
        ...state.presence,
        [userId]: {
          ...existing,
          isTyping: false,
          activity: existing.activity === 'typing' ? 'idle' : existing.activity,
        },
      };
      return {
        ...state,
        presence: nextPresence,
        activeUsers: Object.values(nextPresence),
      };
    }
    case 'PRUNE_STALE_PRESENCE': {
      const pruned = pruneStalePresence(
        state.presence,
        action.payload?.now ?? Date.now(),
        PRESENCE_TTL_MS,
      );
      if (pruned === state.presence) return state;
      return {
        ...state,
        presence: pruned,
        activeUsers: Object.values(pruned),
      };
    }
    case 'CLEAR_PRESENCE':
      return {
        ...state,
        currentDocumentId: null,
        activeUsers: [],
        presence: {},
      };
    case 'SET_ERROR':
      return { ...state, collaborationError: action.payload };
    default:
      return state;
  }
};

export const CollaborationProvider = ({ children }) => {
  const [state, dispatch] = useReducer(collaborationReducer, initialState);
  const { isAuthenticated, user } = useAuth();
  const { showNotification } = useNotification();

  const currentUserId =
    user?._id || user?.id ? String(user._id || user.id) : null;

  const socketRef = useRef(null);
  const currentUserIdRef = useRef(currentUserId);
  const typingTimersRef = useRef(new Map());

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
  }, [currentUserId]);

  const clearTypingTimer = useCallback((userId) => {
    const key = String(userId);
    const existing = typingTimersRef.current.get(key);
    if (existing) {
      clearTimeout(existing);
      typingTimersRef.current.delete(key);
    }
  }, []);

  const clearAllTypingTimers = useCallback(() => {
    for (const timer of typingTimersRef.current.values()) {
      clearTimeout(timer);
    }
    typingTimersRef.current.clear();
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      clearAllTypingTimers();
      socketRef.current = null;
      dispatch({ type: 'SET_SOCKET', payload: null });
      dispatch({ type: 'CLEAR_PRESENCE' });
      return undefined;
    }

    // Initialize socket connection using HttpOnly session cookie
    const socket = io({
      path: '/api/socket/io',
      withCredentials: true,
    });
    socketRef.current = socket;

    socket.on('connect', () => {
      dispatch({ type: 'SET_SOCKET', payload: socket });
    });

    socket.on('disconnect', () => {
      clearAllTypingTimers();
      dispatch({ type: 'SET_SOCKET', payload: null });
      dispatch({ type: 'CLEAR_PRESENCE' });
    });

    socket.on('room-presence', (data) => {
      dispatch({ type: 'SET_ROOM_PRESENCE', payload: data?.users || [] });
    });

    socket.on('active-users', (data) => {
      if (Array.isArray(data?.users)) {
        dispatch({ type: 'SET_ROOM_PRESENCE', payload: data.users });
      }
    });

    socket.on('user-joined', (data) => {
      if (!data?.userId) return;
      if (String(data.userId) !== currentUserIdRef.current) {
        const name = getUserDisplayName(data);
        showNotification(`${name} joined the document`, 'info');
      }
      dispatch({ type: 'UPDATE_PRESENCE', payload: data });
    });

    socket.on('user-left', (data) => {
      if (!data?.userId) return;
      clearTypingTimer(data.userId);
      if (String(data.userId) !== currentUserIdRef.current) {
        const name = getUserDisplayName(data);
        showNotification(`${name} left the document`, 'info');
      }
      dispatch({ type: 'REMOVE_PRESENCE', payload: data.userId });
    });

    socket.on('user-active', (data) => {
      if (!data?.userId) return;
      const uid = String(data.userId);
      dispatch({ type: 'UPDATE_PRESENCE', payload: data });

      clearTypingTimer(uid);
      if (data.isTyping || data.activity === 'typing') {
        const timer = setTimeout(() => {
          typingTimersRef.current.delete(uid);
          dispatch({ type: 'CLEAR_TYPING', payload: uid });
        }, TYPING_TIMEOUT_MS);
        typingTimersRef.current.set(uid, timer);
      }
    });

    socket.on('collaboration-error', (error) => {
      dispatch({ type: 'SET_ERROR', payload: error });
      if (error?.message) {
        showNotification(error.message, 'error');
      }
    });

    return () => {
      clearAllTypingTimers();
      socket.disconnect();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
      dispatch({ type: 'SET_SOCKET', payload: null });
    };
  }, [
    isAuthenticated,
    showNotification,
    clearTypingTimer,
    clearAllTypingTimers,
  ]);

  // Ensure stale presence always clears within 30s even if a disconnect event was missed
  useEffect(() => {
    if (Object.keys(state.presence).length === 0) return undefined;
    const interval = setInterval(() => {
      dispatch({
        type: 'PRUNE_STALE_PRESENCE',
        payload: { now: Date.now() },
      });
    }, 5000);
    return () => clearInterval(interval);
  }, [state.presence]);

  const joinDocument = useCallback((documentId) => {
    if (!documentId) return;
    dispatch({ type: 'SET_CURRENT_DOCUMENT', payload: documentId });
    socketRef.current?.emit('join-document', documentId);
  }, []);

  const leaveDocument = useCallback(
    (documentId) => {
      if (!documentId) return;
      clearAllTypingTimers();
      socketRef.current?.emit('leave-document', documentId);
      dispatch({ type: 'CLEAR_PRESENCE' });
    },
    [clearAllTypingTimers],
  );

  const sendDocumentChange = useCallback((documentId, delta, version) => {
    socketRef.current?.emit('document-change', { documentId, delta, version });
  }, []);

  const sendUserActivity = useCallback((documentId, activity, position) => {
    socketRef.current?.emit('user-activity', {
      documentId,
      activity,
      position,
    });
  }, []);

  const value = useMemo(
    () => ({
      ...state,
      currentUserId,
      joinDocument,
      leaveDocument,
      sendDocumentChange,
      sendUserActivity,
    }),
    [
      state,
      currentUserId,
      joinDocument,
      leaveDocument,
      sendDocumentChange,
      sendUserActivity,
    ],
  );

  return (
    <CollaborationContext.Provider value={value}>
      {children}
    </CollaborationContext.Provider>
  );
};

export const useCollaboration = () => {
  const context = useContext(CollaborationContext);
  if (!context) {
    throw new Error(
      'useCollaboration must be used within CollaborationProvider',
    );
  }
  return context;
};

import { Server } from 'socket.io';
import { parse as parseCookies } from 'cookie';
import Delta from 'quill-delta';
import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import Document from '../../../models/Document';
import {
  canEditDocument,
  canViewDocument,
  getUserColor,
  getUserDisplayName,
  isValidDocumentId,
  sanitizeActivityPayload,
} from '../../../lib/collaboration';

const serializePresenceUser = (entry) => ({
  userId: entry.userId,
  username: entry.username,
  displayName: entry.displayName,
  avatar: entry.avatar,
  color: entry.color,
  activity: entry.activity,
  isTyping: entry.isTyping,
  position: entry.position,
  lastSeen: entry.lastSeen,
});

const listRoomUsers = (roomMap) =>
  Array.from(roomMap.values()).map(serializePresenceUser);

const socketHandler = (req, res) => {
  if (!res.socket.server.io) {
    const io = new Server(res.socket.server, {
      path: '/api/socket/io',
      cors: { origin: '*' },
    });

    const presenceRooms = new Map();
    io.presenceRooms = presenceRooms;

    io.use(async (socket, next) => {
      try {
        await dbConnect();
        const cookies = parseCookies(socket.handshake.headers?.cookie || '');
        const headers = { ...socket.handshake.headers };
        const authToken = socket.handshake.auth?.token;
        if (authToken) {
          headers.authorization = `Bearer ${authToken}`;
        }
        const user = await verifyToken({
          headers,
          cookies,
          socket: { remoteAddress: socket.handshake.address },
        });
        socket.userId = user._id || user.id;
        const userIdStr = String(socket.userId);
        socket.user = {
          userId: userIdStr,
          username: user.username || null,
          displayName: user.displayName || user.username || null,
          avatar: user.avatar || null,
        };
        next();
      } catch (error) {
        next(new Error('Unauthorized'));
      }
    });

    io.on('connection', (socket) => {
      const userId = String(socket.userId);
      const userMeta = socket.user || {
        userId,
        username: null,
        displayName: null,
        avatar: null,
      };
      const socketDocuments = new Set();

      const leaveRoom = (documentId) => {
        if (!documentId || !socketDocuments.has(documentId)) return;
        socketDocuments.delete(documentId);
        socket.leave?.(documentId);

        const roomMap = presenceRooms.get(documentId);
        if (!roomMap) return;

        const entry = roomMap.get(userId);
        if (!entry) return;

        entry.socketIds.delete(socket.id);
        if (entry.socketIds.size === 0) {
          roomMap.delete(userId);
          const users = listRoomUsers(roomMap);
          if (roomMap.size === 0) {
            presenceRooms.delete(documentId);
          }

          socket.to(documentId).emit('user-left', {
            documentId,
            userId,
            username: entry.username,
            displayName: entry.displayName,
            timestamp: new Date(),
          });
          socket.to(documentId).emit('active-users', { documentId, users });
        }
      };

      // Join document room after verifying view access
      socket.on('join-document', async (payload, ack) => {
        const documentId =
          typeof payload === 'string' ? payload : payload?.documentId;

        try {
          if (!isValidDocumentId(documentId)) {
            const err = {
              code: 'INVALID_DOCUMENT',
              message: 'Invalid document ID',
              documentId,
            };
            socket.emit('collaboration-error', err);
            ack?.({ ok: false, error: err.message });
            return;
          }

          await dbConnect();
          const document = await Document.findById(documentId);
          if (!document) {
            const err = {
              code: 'NOT_FOUND',
              message: 'Document not found',
              documentId,
            };
            socket.emit('collaboration-error', err);
            ack?.({ ok: false, error: err.message });
            return;
          }

          if (!canViewDocument(document, userId)) {
            const err = {
              code: 'FORBIDDEN',
              message: 'Access denied',
              documentId,
            };
            socket.emit('collaboration-error', err);
            ack?.({ ok: false, error: err.message });
            return;
          }

          socket.join(documentId);
          socketDocuments.add(documentId);

          let roomMap = presenceRooms.get(documentId);
          if (!roomMap) {
            roomMap = new Map();
            presenceRooms.set(documentId, roomMap);
          }

          const now = new Date();
          let entry = roomMap.get(userId);
          const isNewPresence = !entry;
          if (!entry) {
            entry = {
              userId,
              username: userMeta.username,
              displayName: getUserDisplayName(userMeta),
              avatar: userMeta.avatar,
              color: getUserColor(userId),
              activity: 'idle',
              isTyping: false,
              position: null,
              lastSeen: now,
              socketIds: new Set(),
            };
            roomMap.set(userId, entry);
          } else {
            entry.lastSeen = now;
          }
          entry.socketIds.add(socket.id);

          const users = listRoomUsers(roomMap);
          socket.emit('room-presence', { documentId, users });
          socket.emit('active-users', { documentId, users });

          if (isNewPresence) {
            socket.to(documentId).emit('user-joined', {
              documentId,
              ...serializePresenceUser(entry),
              timestamp: now,
            });
            socket.to(documentId).emit('active-users', { documentId, users });
          }

          socket.emit('document-state', {
            documentId,
            content: document.content || [],
            version: document.version || 0,
          });
          ack?.({ ok: true, documentId, users });
        } catch (error) {
          console.error('Socket join-document error:', error);
          socket.emit('collaboration-error', {
            code: 'SERVER_ERROR',
            message: 'Failed to join document',
            documentId,
          });
          ack?.({ ok: false, error: 'Failed to join document' });
        }
      });

      socket.on('leave-document', (payload) => {
        const documentId =
          typeof payload === 'string' ? payload : payload?.documentId;
        leaveRoom(documentId);
      });

      // Handle document changes with Operational Transform and edit permission check
      socket.on('document-change', async (data) => {
        const { documentId, delta, version } = data || {};
        try {
          if (
            !isValidDocumentId(documentId) ||
            !socketDocuments.has(documentId) ||
            !Array.isArray(delta)
          ) {
            return;
          }

          await dbConnect();
          const document = await Document.findById(documentId);
          if (!document) return;

          if (!canEditDocument(document, userId)) {
            socket.emit('collaboration-error', {
              code: 'FORBIDDEN',
              message: 'Edit permission required',
              documentId,
            });
            return;
          }

          const currentDelta = new Delta(document.content || []);
          const incomingDelta = new Delta(delta);
          const transformedDelta = currentDelta.transform(incomingDelta, true);
          const newDelta = currentDelta.compose(transformedDelta);
          const nextVersion =
            (typeof document.version === 'number'
              ? document.version
              : Number(version) || 0) + 1;

          await Document.findByIdAndUpdate(documentId, {
            content: newDelta.ops,
            lastModified: new Date(),
            lastModifiedBy: socket.userId,
            version: nextVersion,
          });

          socket.to(documentId).emit('document-update', {
            documentId,
            delta: transformedDelta.ops,
            version: nextVersion,
            userId,
          });
        } catch (error) {
          console.error('Socket document-change error:', error);
        }
      });

      // Presence, cursor, and typing indicators
      socket.on('user-activity', (data) => {
        const documentId = data?.documentId;
        if (
          !isValidDocumentId(documentId) ||
          !socketDocuments.has(documentId)
        ) {
          return;
        }

        const { activity, position } = sanitizeActivityPayload(data);
        const now = new Date();
        const isTyping = activity === 'typing';

        const roomMap = presenceRooms.get(documentId);
        const entry = roomMap?.get(userId);
        if (entry) {
          entry.activity = activity;
          entry.isTyping = isTyping;
          if (position !== null) {
            entry.position = position;
          }
          entry.lastSeen = now;
        }

        socket.to(documentId).emit('user-active', {
          documentId,
          userId,
          username: entry?.username ?? userMeta.username,
          displayName: entry?.displayName ?? getUserDisplayName(userMeta),
          avatar: entry?.avatar ?? userMeta.avatar,
          color: entry?.color ?? getUserColor(userId),
          activity,
          isTyping,
          position: position ?? entry?.position ?? null,
          timestamp: now,
        });
      });

      socket.on('disconnect', () => {
        for (const documentId of [...socketDocuments]) {
          leaveRoom(documentId);
        }
      });
    });

    res.socket.server.io = io;
  }
  res.end();
};

export default socketHandler;

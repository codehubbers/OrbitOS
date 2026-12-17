import { Server } from 'socket.io';
import { parse as parseCookies } from 'cookie';
import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import Document from '../../../models/Document';
import Delta from 'quill-delta';
import { hasDocumentPermission } from '../../../lib/documentAccess';
import {
  getAllowedSocketOrigins,
  isAllowedSocketOrigin,
} from '../../../lib/socketOrigins';

const DOCUMENT_ID = /^[a-f0-9]{24}$/i;

const loadAuthorizedDocument = async (socket, documentId, permission) => {
  if (typeof documentId !== 'string' || !DOCUMENT_ID.test(documentId)) {
    return null;
  }

  const document = await Document.findById(documentId);
  return hasDocumentPermission(document, socket.userId, permission)
    ? document
    : null;
};

const denyDocumentEvent = (socket) =>
  socket.emit('document-error', {
    error: 'Document not found or access denied',
  });

const socketHandler = (req, res) => {
  if (!res.socket.server.io) {
    const allowedOrigins = getAllowedSocketOrigins();
    const io = new Server(res.socket.server, {
      path: '/api/socket/io',
      cors: {
        origin: (origin, callback) =>
          callback(null, isAllowedSocketOrigin(origin, allowedOrigins)),
      },
      allowRequest: (request, callback) =>
        callback(
          null,
          isAllowedSocketOrigin(request.headers.origin, allowedOrigins),
        ),
    });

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
        next();
      } catch (error) {
        next(new Error('Unauthorized'));
      }
    });

    io.on('connection', (socket) => {
      console.log('User connected:', socket.userId);

      // Join document room
      socket.on('join-document', async (documentId) => {
        try {
          const document = await loadAuthorizedDocument(
            socket,
            documentId,
            'view',
          );
          if (!document) return denyDocumentEvent(socket);

          await socket.join(documentId);
          socket.emit('document-state', document.content);
          socket.to(documentId).emit('user-joined', {
            userId: socket.userId,
            timestamp: new Date(),
          });
        } catch (error) {
          denyDocumentEvent(socket);
        }
      });

      // Handle document changes with Operational Transform
      socket.on('document-change', async (data = {}) => {
        const payload = data && typeof data === 'object' ? data : {};
        const { documentId, delta } = payload;
        try {
          if (!socket.rooms.has(documentId)) return denyDocumentEvent(socket);
          const document = await loadAuthorizedDocument(
            socket,
            documentId,
            'edit',
          );
          if (!document) return denyDocumentEvent(socket);

          const operations = Array.isArray(delta) ? delta : delta?.ops;
          if (!Array.isArray(operations) || operations.length > 1000) {
            return socket.emit('document-error', {
              error: 'Invalid document change',
            });
          }

          const currentDelta = new Delta(document.content);
          const incomingDelta = new Delta(operations);

          // Transform deltas to handle concurrent edits :cite[1]
          const transformedDelta = currentDelta.transform(incomingDelta, true);
          const newDelta = currentDelta.compose(transformedDelta);
          const version = (document.version || 0) + 1;

          // Use the server's version, never a version supplied by the client.
          const updated = await Document.findOneAndUpdate(
            {
              _id: documentId,
              $or: [
                { owner: socket.userId },
                {
                  collaborators: {
                    $elemMatch: {
                      user: socket.userId,
                      permission: 'edit',
                    },
                  },
                },
              ],
            },
            {
              content: newDelta.ops,
              lastModified: new Date(),
              lastModifiedBy: socket.userId,
              version,
            },
          );
          if (!updated) return denyDocumentEvent(socket);

          socket.to(documentId).emit('document-update', {
            delta: transformedDelta,
            version,
            userId: socket.userId,
          });
        } catch (error) {
          denyDocumentEvent(socket);
        }
      });

      // Presence indicators :cite[8]
      socket.on('user-activity', async (data = {}) => {
        const payload = data && typeof data === 'object' ? data : {};
        const { documentId, activity, position } = payload;
        try {
          if (!socket.rooms.has(documentId)) return denyDocumentEvent(socket);
          const document = await loadAuthorizedDocument(
            socket,
            documentId,
            'view',
          );
          if (!document) return denyDocumentEvent(socket);

          socket.to(documentId).emit('user-active', {
            userId: socket.userId,
            activity,
            position,
            timestamp: new Date(),
          });
        } catch (error) {
          denyDocumentEvent(socket);
        }
      });

      socket.on('disconnect', () => {
        console.log('User disconnected:', socket.userId);
      });
    });

    res.socket.server.io = io;
  }
  res.end();
};

export default socketHandler;

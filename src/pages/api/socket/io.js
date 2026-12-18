import { Server } from 'socket.io';
import { parse as parseCookies } from 'cookie';
import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import Document from '../../../models/Document';
import Delta from 'quill-delta';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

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

async function authenticate(socket, next) {
  try {
    await dbConnect();
    // The session lives in the HttpOnly "token" cookie, which the browser
    // sends with the handshake. The page itself can't read it.
    const headers = socket.handshake.headers;
    const user = await verifyToken({
      headers,
      cookies: cookie.parse(headers.cookie || ''),
      socket: { remoteAddress: socket.handshake.address },
    });
    socket.userId = String(user._id);
    next();
  } catch {
    next(new Error('Unauthorized'));
  }
}

async function loadDoc(documentId, userId, wantEdit) {
  if (typeof documentId !== 'string' || !OBJECT_ID.test(documentId)) {
    return null;
  }
  const doc = await Document.findById(documentId);
  return canAccess(doc, userId, wantEdit) ? doc : null;
}

function onConnection(socket) {
  socket.on('join-document', async (documentId) => {
    try {
      const doc = await loadDoc(documentId, socket.userId, false);
      if (!doc) return socket.emit('document-error', 'Document not found');

        // Send current document state
        const document = await Document.findById(documentId);
        if (document) {
          socket.emit('document-state', document.content);
        }
      });
      socket.emit('document-state', {
        content: doc.content,
        version: doc.version,
      });
    } catch (err) {
      console.error('join-document failed:', err.message);
    }
  });

      // Handle document changes with Operational Transform
      socket.on('document-change', async (data) => {
        const { documentId, delta, version } = data;

        const document = await Document.findById(documentId);
        if (!document) return;
        const currentDelta = new Delta(document.content);
        const incomingDelta = new Delta(delta);

      const doc = await loadDoc(documentId, socket.userId, true);
      if (!doc) return socket.emit('document-error', 'No edit permission');

      const current = new Delta(doc.content);
      const incoming = current.transform(new Delta(delta), true);
      const version = (doc.version || 0) + 1;

      doc.content = current.compose(incoming).ops;
      doc.version = version;
      doc.lastModified = new Date();
      doc.lastModifiedBy = socket.userId;
      await doc.save();

      socket.to(documentId).emit('document-update', {
        delta: incoming,
        version,
        userId: socket.userId,
      });
    } catch (err) {
      console.error('document-change failed:', err.message);
    }
  });

  socket.on('user-activity', (data) => {
    const documentId = data?.documentId;
    // Only people already in the room can broadcast to it.
    if (!socket.rooms.has(documentId)) return;
    socket.to(documentId).emit('user-active', {
      userId: socket.userId,
      activity: data.activity,
      position: data.position,
      timestamp: new Date(),
    });
  });
}

export default function socketHandler(req, res) {
  if (!res.socket.server.io) {
    const io = new Server(res.socket.server, { path: '/api/socket/io' });
    io.use(authenticate);
    io.on('connection', onConnection);
    res.socket.server.io = io;
  }
  res.end();
}

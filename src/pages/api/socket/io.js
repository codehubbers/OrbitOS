import { Server } from 'socket.io';
import { parse as parseCookies } from 'cookie';
import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import Document from '../../../models/Document';
import Delta from 'quill-delta';

const OBJECT_ID = /^[a-f0-9]{24}$/i;

function getId(value) {
  return String(value?._id || value?.id || value || '');
}

export function canAccess(doc, userId, wantEdit = false) {
  if (!doc || !userId) return false;
  if (getId(doc.owner) === getId(userId)) return true;

  const collaboration = doc.collaborators?.find(
    (item) => getId(item.user) === getId(userId),
  );
  return Boolean(
    collaboration && (!wantEdit || collaboration.permission === 'edit'),
  );
}

async function authenticate(socket, next) {
  try {
    await dbConnect();
    const headers = { ...socket.handshake.headers };
    const authToken = socket.handshake.auth?.token;
    if (authToken) {
      headers.authorization = `Bearer ${authToken}`;
    }

    const user = await verifyToken({
      headers,
      cookies: parseCookies(headers.cookie || ''),
      socket: { remoteAddress: socket.handshake.address },
    });
    socket.userId = getId(user._id || user.id);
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

      await socket.join(documentId);
      socket.to(documentId).emit('user-joined', {
        userId: socket.userId,
        timestamp: new Date(),
      });
      socket.emit('document-state', {
        content: doc.content,
        version: doc.version,
      });
    } catch (err) {
      console.error('join-document failed:', err.message);
    }
  });

  socket.on('document-change', async (data) => {
    try {
      const { documentId, delta } = data || {};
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

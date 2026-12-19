// Files kept in the user's own Google Drive (the hidden app folder that
// the drive.appdata scope gives us). Each user only ever sees their own
// Drive, because the token comes from their own cookie.
import { Readable } from 'stream';
import dbConnect from '../../../lib/mongodb';
import { verifyToken } from '../../../lib/auth';
import { isAuthError } from '../../../lib/authErrors';
import { getDriveClient } from '../../../lib/googleDrive';

const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/;
const MAX_NAME = 255;
const FIELDS = 'id, name, mimeType, modifiedTime, size';

export const config = {
  api: { bodyParser: { sizeLimit: '5mb' } },
};

const toFile = (f) => ({
  id: f.id,
  name: f.name,
  mimeType: f.mimeType,
  size: f.size ? Number(f.size) : 0,
  lastModified: f.modifiedTime,
});

const asMedia = (content) => ({
  mimeType: 'text/plain',
  body: Readable.from([String(content ?? '')]),
});

function validName(name) {
  return typeof name === 'string' && name.trim() && name.length <= MAX_NAME;
}

async function listFiles(drive) {
  const files = [];
  let pageToken;
  do {
    const { data } = await drive.files.list({
      spaces: 'appDataFolder',
      fields: `nextPageToken, files(${FIELDS})`,
      orderBy: 'modifiedTime desc',
      pageSize: 100,
      pageToken,
    });
    files.push(...data.files.map(toFile));
    pageToken = data.nextPageToken;
  } while (pageToken && files.length < 1000);
  return files;
}

async function readFile(drive, id) {
  const { data: meta } = await drive.files.get({ fileId: id, fields: FIELDS });
  const { data } = await drive.files.get(
    { fileId: id, alt: 'media' },
    { responseType: 'text' },
  );
  return { ...toFile(meta), content: data };
}

export default async function handler(req, res) {
  try {
    await dbConnect();
    await verifyToken(req);
  } catch (error) {
    if (isAuthError(error)) {
      return res.status(401).json({ error: 'Not signed in' });
    }
    return res.status(500).json({ error: 'Failed to verify session' });
  }

  const drive = getDriveClient(req);
  if (!drive) {
    return res.status(401).json({ error: 'Google Drive is not connected' });
  }

  const id = req.query.id ?? req.body?.id;
  if (id !== undefined && !(typeof id === 'string' && DRIVE_ID.test(id))) {
    return res.status(400).json({ error: 'Invalid file id' });
  }

  try {
    switch (req.method) {
      case 'GET':
        return res.json(
          id ? await readFile(drive, id) : await listFiles(drive),
        );

      case 'POST': {
        const { name, content } = req.body || {};
        if (!validName(name)) {
          return res.status(400).json({ error: 'File name is required' });
        }
        const { data } = await drive.files.create({
          requestBody: { name: name.trim(), parents: ['appDataFolder'] },
          media: asMedia(content),
          fields: FIELDS,
        });
        return res.status(201).json(toFile(data));
      }

      case 'PUT': {
        if (!id) return res.status(400).json({ error: 'File id is required' });
        const { name, content } = req.body || {};
        if (name !== undefined && !validName(name)) {
          return res.status(400).json({ error: 'Invalid file name' });
        }
        const { data } = await drive.files.update({
          fileId: id,
          requestBody: name !== undefined ? { name: name.trim() } : {},
          ...(content !== undefined ? { media: asMedia(content) } : {}),
          fields: FIELDS,
        });
        return res.json(toFile(data));
      }

      case 'DELETE':
        if (!id) return res.status(400).json({ error: 'File id is required' });
        await drive.files.delete({ fileId: id });
        return res.json({ message: 'File deleted' });

      default:
        res.setHeader('Allow', 'GET, POST, PUT, DELETE');
        return res.status(405).json({ error: 'Method not allowed' });
    }
  } catch (error) {
    const status = error.code || error.response?.status;
    if (status === 401 || status === 403) {
      return res.status(401).json({ error: 'Google Drive session expired' });
    }
    if (status === 404) {
      return res.status(404).json({ error: 'File not found' });
    }
    console.error('Drive request failed:', error.message);
    return res.status(502).json({ error: 'Google Drive request failed' });
  }
}

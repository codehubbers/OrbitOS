// Binary uploads stored in GridFS (#128), against a real MongoDB.
import { createHash, randomBytes } from 'crypto';
import mongoose from 'mongoose';
import registerHandler from '@/pages/api/auth/register';
import filesHandler from '@/pages/api/files/index';
import fileHandler from '@/pages/api/files/[id]';
import * as uploadRoute from '@/pages/api/files/upload';
import File from '@/models/File';
import { MAX_UPLOAD_BYTES } from '@/lib/uploadLimits';
import { createClient, startApiServer } from './helpers/apiServer';

const {
  migrateBase64Files,
  raiseOldFileSizeLimit,
} = require('../../scripts/migrate-files-to-gridfs');

let api;
let alice;
let bob;

async function register(username) {
  const browser = createClient(api.url);
  const res = await browser.post('/api/auth/register', {
    username,
    email: `${username}@example.com`,
    password: `${username}-password`,
  });
  expect(res.status).toBe(201);
  return browser;
}

function audioForm(bytes, name = 'song.mp3', type = 'audio/mpeg') {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), name);
  return form;
}

async function upload(owner, bytes, name, type) {
  const res = await owner.postForm(
    '/api/files/upload',
    audioForm(bytes, name, type),
  );
  expect(res.status).toBe(201);
  return res.body.file;
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const db = () => mongoose.connection.db;
const stored = async () => ({
  files: await db().collection('files.files').countDocuments(),
  chunks: await db().collection('files.chunks').countDocuments(),
});

beforeAll(async () => {
  api = await startApiServer({
    '/api/auth/register': registerHandler,
    '/api/files/upload': uploadRoute,
    '/api/files': filesHandler,
    '/api/files/[id]': fileHandler,
  });
  alice = await register('alice');
  bob = await register('bob');
});

afterAll(() => api.close());

describe('a 40 MB song', () => {
  const song = randomBytes(40 * 1024 * 1024);
  let file;

  beforeAll(async () => {
    file = await upload(alice, song, 'long-mix.mp3');
  }, 60000);

  it('is stored in GridFS, not in the File document', async () => {
    expect(file).toMatchObject({
      name: 'long-mix.mp3',
      mimeType: 'audio/mpeg',
      size: song.length,
      content: '',
    });
    const doc = await File.findById(file._id).lean();
    expect(doc.content).toBe('');
    expect(doc.gridfsId).toBeDefined();
    const meta = await db()
      .collection('files.files')
      .findOne({ _id: doc.gridfsId });
    expect(meta.length).toBe(song.length);
  });

  it('comes back byte for byte, with the #120 headers', async () => {
    const res = await alice.getBytes(`/api/files/${file._id}`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('audio/mpeg');
    expect(res.headers.get('content-length')).toBe(String(song.length));
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('content-security-policy')).toContain('sandbox');
    expect(res.headers.get('accept-ranges')).toBe('bytes');
    expect(sha256(res.bytes)).toBe(sha256(song));
  }, 60000);

  it('answers a seek with only the requested bytes', async () => {
    // Across a chunk boundary (GridFS chunks are 255 KB).
    const start = 255 * 1024 - 50;
    const res = await alice.getBytes(`/api/files/${file._id}`, {
      range: `bytes=${start}-${start + 99}`,
    });
    expect(res.status).toBe(206);
    expect(res.headers.get('content-range')).toBe(
      `bytes ${start}-${start + 99}/${song.length}`,
    );
    expect(res.headers.get('content-length')).toBe('100');
    expect(res.bytes.equals(song.subarray(start, start + 100))).toBe(true);
  });

  it('answers a suffix range and refuses an unsatisfiable one', async () => {
    const tail = await alice.getBytes(`/api/files/${file._id}`, {
      range: 'bytes=-10',
    });
    expect(tail.status).toBe(206);
    expect(tail.bytes.equals(song.subarray(song.length - 10))).toBe(true);

    const past = await alice.getBytes(`/api/files/${file._id}`, {
      range: `bytes=${song.length}-`,
    });
    expect(past.status).toBe(416);
    expect(past.headers.get('content-range')).toBe(`bytes */${song.length}`);
  });

  it('is not readable by another user', async () => {
    expect((await bob.getBytes(`/api/files/${file._id}`)).status).toBe(404);
  });

  it('is listed with its size and no content by ?meta=1', async () => {
    const listed = (await alice.get('/api/files?meta=1')).body.files.find(
      (f) => f._id === file._id,
    );
    expect(listed).toMatchObject({ size: song.length, mimeType: 'audio/mpeg' });
    expect(listed).not.toHaveProperty('content');
  });
});

describe('uploads that are refused store nothing', () => {
  it('refuses a visitor without a session', async () => {
    const before = await stored();
    const visitor = createClient(api.url);
    const res = await visitor.postForm(
      '/api/files/upload',
      audioForm(randomBytes(1024)),
    );
    expect(res.status).toBe(401);
    expect(await stored()).toEqual(before);
  });

  it('refuses one byte over the limit and removes the partial upload', async () => {
    const before = await stored();
    const documents = await File.countDocuments();
    const res = await alice.postForm(
      '/api/files/upload',
      audioForm(Buffer.alloc(MAX_UPLOAD_BYTES + 1)),
    );
    expect(res.status).toBe(413);
    expect(await stored()).toEqual(before);
    expect(await File.countDocuments()).toBe(documents);
  }, 60000);

  it('refuses a declared size far over the limit before reading it', async () => {
    const before = await stored();
    const res = await alice.postForm(
      '/api/files/upload',
      audioForm(Buffer.alloc(MAX_UPLOAD_BYTES + 1024 * 1024)),
    );
    expect(res.status).toBe(413);
    expect(await stored()).toEqual(before);
  }, 60000);

  it('refuses types that are not audio or images', async () => {
    const before = await stored();
    const html = await alice.postForm(
      '/api/files/upload',
      audioForm(
        Buffer.from('<script>alert(1)</script>'),
        'page.html',
        'text/html',
      ),
    );
    expect(html.status).toBe(415);
    expect(await stored()).toEqual(before);
  });

  it('refuses a request without a file part', async () => {
    const form = new FormData();
    form.append('name', 'nothing.mp3');
    const res = await alice.postForm('/api/files/upload', form);
    expect(res.status).toBe(400);
  });

  it('answers 405 to anything but POST', async () => {
    expect((await alice.get('/api/files/upload')).status).toBe(405);
  });
});

describe('deleting', () => {
  it("removes the owner's bytes from GridFS", async () => {
    const before = await stored();
    const file = await upload(
      alice,
      randomBytes(600 * 1024),
      'short.ogg',
      'audio/ogg',
    );
    expect((await stored()).files).toBe(before.files + 1);

    expect((await alice.delete(`/api/files/${file._id}`)).status).toBe(200);
    expect(await stored()).toEqual(before);
  });

  it('keeps the bytes when a collaborator only unshares', async () => {
    const file = await upload(
      alice,
      randomBytes(1024),
      'shared.wav',
      'audio/wav',
    );
    const bobId = (
      await mongoose.connection.db
        .collection('users')
        .findOne({ username: 'bob' })
    )._id;
    await File.updateOne(
      { _id: file._id },
      { $push: { collaborators: { user: bobId, permission: 'view' } } },
    );
    const before = await stored();

    expect((await bob.delete(`/api/files/${file._id}`)).status).toBe(200);
    expect(await stored()).toEqual(before);
    expect((await alice.getBytes(`/api/files/${file._id}`)).status).toBe(200);
  });
});

describe('saving over an uploaded file', () => {
  // Paint opens an uploaded PNG and saves the drawing back as a data URL
  // under the same id: the new bytes must be what comes back.
  it('serves the saved content and removes the old bytes', async () => {
    const before = await stored();
    const file = await upload(
      alice,
      randomBytes(4096),
      'photo.png',
      'image/png',
    );
    const drawing = randomBytes(1500);

    const res = await alice.post('/api/files', {
      id: file._id,
      content: `data:image/png;base64,${drawing.toString('base64')}`,
      mimeType: 'image/png',
    });
    expect(res.status).toBe(200);
    expect(res.body.file.gridfsId).toBeUndefined();
    expect(res.body.file.size).toBe(drawing.length);

    const back = await alice.getBytes(`/api/files/${file._id}`);
    expect(back.status).toBe(200);
    expect(sha256(back.bytes)).toBe(sha256(drawing));
    expect(await stored()).toEqual(before);
  });

  it('gives a new file saved as JSON its decoded size', async () => {
    const drawing = randomBytes(999);
    const res = await alice.post('/api/files', {
      name: 'new.png',
      content: `data:image/png;base64,${drawing.toString('base64')}`,
      mimeType: 'image/png',
    });
    expect(res.status).toBe(201);
    expect(res.body.file.size).toBe(drawing.length);
  });

  it('keeps the bytes when the save is refused', async () => {
    const file = await upload(
      alice,
      randomBytes(2048),
      'kept.png',
      'image/png',
    );
    const before = await stored();

    const res = await bob.post('/api/files', {
      id: file._id,
      content: 'data:image/png;base64,AAAA',
    });
    expect(res.status).toBe(404);
    expect(await stored()).toEqual(before);
    expect((await alice.getBytes(`/api/files/${file._id}`)).status).toBe(200);
  });
});

describe('files saved before GridFS', () => {
  const aliceId = async () =>
    (
      await mongoose.connection.db
        .collection('users')
        .findOne({ username: 'alice' })
    )._id;
  const dataUrl = (type, bytes) =>
    `data:${type};base64,${bytes.toString('base64')}`;

  it('are still served from their base64 content', async () => {
    const bytes = randomBytes(2048);
    const old = await File.create({
      name: 'old.mp3',
      owner: await aliceId(),
      mimeType: 'audio/mpeg',
      content: dataUrl('audio/mpeg', bytes),
    });
    const res = await alice.getBytes(`/api/files/${old._id}`, {
      range: 'bytes=0-9',
    });
    expect(res.status).toBe(206);
    expect(res.bytes.equals(bytes.subarray(0, 10))).toBe(true);
  });

  it('move to GridFS with the migration, which a dry run only lists', async () => {
    await File.deleteMany({ gridfsId: { $exists: false } });
    const owner = await aliceId();
    const song = randomBytes(300 * 1024);
    const picture = randomBytes(1024);
    const audio = await File.create({
      name: 'tape.mp3',
      owner,
      mimeType: 'audio/mpeg',
      content: dataUrl('audio/mpeg', song),
    });
    const image = await File.create({
      name: 'cover.png',
      owner,
      mimeType: 'image/png',
      content: dataUrl('image/png', picture),
    });
    const text = await File.create({
      name: 'notes.txt',
      owner,
      content: 'data:audio/mpeg,not-base64',
    });
    const lines = [];
    const log = (line) => lines.push(line);

    const before = await stored();
    expect(await migrateBase64Files(db(), { dryRun: true, log })).toEqual({
      found: 2,
      moved: 0,
      bytes: 0,
      skipped: 1,
    });
    expect(await stored()).toEqual(before);
    expect((await File.findById(audio._id).lean()).gridfsId).toBeUndefined();

    expect(await migrateBase64Files(db(), { log })).toEqual({
      found: 2,
      moved: 2,
      bytes: song.length + picture.length,
      skipped: 1,
    });
    const moved = await File.findById(audio._id).lean();
    expect(moved).toMatchObject({
      content: '',
      size: song.length,
      mimeType: 'audio/mpeg',
    });
    expect(moved.gridfsId).toBeDefined();
    const res = await alice.getBytes(`/api/files/${audio._id}`);
    expect(sha256(res.bytes)).toBe(sha256(song));
    expect(
      (await alice.getBytes(`/api/files/${image._id}`)).bytes.equals(picture),
    ).toBe(true);
    expect((await File.findById(text._id).lean()).content).toBe(
      'data:audio/mpeg,not-base64',
    );

    // A second run has nothing left to do.
    expect(await migrateBase64Files(db(), { log })).toEqual({
      found: 0,
      moved: 0,
      bytes: 0,
      skipped: 1,
    });
  });
});

describe("a user's own permissions.maxFileSize", () => {
  const MB = 1024 * 1024;
  let carol;
  const setLimit = (bytes) =>
    db()
      .collection('users')
      .updateOne(
        { username: 'carol' },
        { $set: { 'permissions.maxFileSize': bytes } },
      );

  beforeAll(async () => {
    carol = await register('carol');
    await setLimit(1 * MB);
  });

  it('lets a file up to the limit through', async () => {
    await upload(carol, randomBytes(1 * MB), 'exactly-1mb.mp3');
  });

  it('refuses one byte more, says the limit and stores nothing', async () => {
    const before = await stored();
    const res = await carol.postForm(
      '/api/files/upload',
      audioForm(randomBytes(1 * MB + 1)),
    );
    expect(res.status).toBe(413);
    expect(res.body).toMatchObject({
      error: 'File is too large: the limit is 1 MB',
      maxBytes: 1 * MB,
    });
    expect(await stored()).toEqual(before);
  });

  it('applies to files saved as JSON too', async () => {
    const big = `data:audio/mpeg;base64,${randomBytes(1 * MB + 1).toString('base64')}`;
    const res = await carol.post('/api/files', {
      name: 'big.mp3',
      content: big,
    });
    expect(res.status).toBe(413);
    expect(res.body.maxBytes).toBe(1 * MB);
    expect(
      (await carol.post('/api/files', { name: 'small.txt', content: 'hello' }))
        .status,
    ).toBe(201);
  });

  it('set to 0, turns uploads and saves off and stores nothing', async () => {
    await setLimit(0);
    try {
      const before = await stored();
      const res = await carol.postForm(
        '/api/files/upload',
        audioForm(randomBytes(10)),
      );
      expect(res.status).toBe(403);
      expect(res.body.maxBytes).toBe(0);

      const saved = await carol.post('/api/files', {
        name: 'note.txt',
        content: 'hello',
      });
      expect(saved.status).toBe(403);
      expect(await stored()).toEqual(before);
    } finally {
      await setLimit(1 * MB);
    }
  });

  it('is raised from the old 10 MB default by the migration, and only that value', async () => {
    const dave = await register('dave');
    expect(dave.hasSession()).toBe(true);
    await db()
      .collection('users')
      .updateOne(
        { username: 'dave' },
        { $set: { 'permissions.maxFileSize': 10 * MB } },
      );
    const lines = [];
    const log = (line) => lines.push(line);
    const limitOf = async (username) =>
      (await db().collection('users').findOne({ username })).permissions
        .maxFileSize;

    expect(await raiseOldFileSizeLimit(db(), { dryRun: true, log })).toBe(1);
    expect(await limitOf('dave')).toBe(10 * MB);

    expect(await raiseOldFileSizeLimit(db(), { log })).toBe(1);
    expect(await limitOf('dave')).toBe(MAX_UPLOAD_BYTES);
    expect(await limitOf('carol')).toBe(1 * MB);
    expect(await raiseOldFileSizeLimit(db(), { log })).toBe(0);
  });
});

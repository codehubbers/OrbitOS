import mongoose from 'mongoose';
import registerHandler from '@/pages/api/auth/register';
import filesHandler from '@/pages/api/files/index';
import fileHandler from '@/pages/api/files/[id]';
import File from '@/models/File';
import { createClient, startApiServer } from './helpers/apiServer';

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

async function createFile(owner, name, content) {
  const res = await owner.post('/api/files', { name, content });
  expect(res.status).toBe(201);
  return res.body.file._id;
}

const names = (res) => res.body.files.map((file) => file.name);

beforeAll(async () => {
  api = await startApiServer({
    '/api/auth/register': registerHandler,
    '/api/files': filesHandler,
    '/api/files/[id]': fileHandler,
  });
  alice = await register('alice');
  bob = await register('bob');
});

afterAll(() => api.close());

describe('a file belongs to the user who created it', () => {
  let fileId;

  beforeAll(async () => {
    fileId = await createFile(alice, 'diary.txt', 'dear diary');
  });

  it('is listed and readable by its owner', async () => {
    expect(names(await alice.get('/api/files'))).toContain('diary.txt');
    const read = await alice.get(`/api/files/${fileId}`);
    expect(read.status).toBe(200);
    expect(read.text).toBe('dear diary');
  });

  it('is not listed, found or readable for another user', async () => {
    expect(names(await bob.get('/api/files'))).not.toContain('diary.txt');
    expect(names(await bob.get('/api/files?search=diary'))).toEqual([]);
    expect((await bob.get(`/api/files/${fileId}`)).status).toBe(404);
  });

  it('cannot be overwritten by another user', async () => {
    const save = await bob.post('/api/files', {
      id: fileId,
      content: 'bob was here',
    });
    expect(save.status).toBe(404);
    expect((await alice.get(`/api/files/${fileId}`)).text).toBe('dear diary');
  });

  it('cannot be deleted by another user', async () => {
    expect((await bob.delete(`/api/files/${fileId}`)).status).toBe(403);
    expect((await alice.get(`/api/files/${fileId}`)).status).toBe(200);
  });

  it('is deleted for good when its owner deletes it', async () => {
    const gone = await createFile(alice, 'draft.txt', 'scratch');
    expect((await alice.delete(`/api/files/${gone}`)).status).toBe(200);
    expect((await alice.get(`/api/files/${gone}`)).status).toBe(404);
    expect(names(await alice.get('/api/files'))).not.toContain('draft.txt');
  });
});

describe('a malformed file id', () => {
  it('is simply not found, for reading and for deleting', async () => {
    expect((await alice.get('/api/files/not-an-id')).status).toBe(404);
    expect((await alice.delete('/api/files/not-an-id')).status).toBe(404);
  });
});

describe('without a session', () => {
  let fileId;

  beforeAll(async () => {
    fileId = await createFile(alice, 'private.txt', 'secret');
  });

  it('answers 401 to every file route', async () => {
    const anonymous = createClient(api.url);
    expect((await anonymous.get('/api/files')).status).toBe(401);
    expect((await anonymous.get(`/api/files/${fileId}`)).status).toBe(401);
    expect(
      (await anonymous.post('/api/files', { name: 'x.txt', content: '' }))
        .status,
    ).toBe(401);
    expect((await anonymous.delete(`/api/files/${fileId}`)).status).toBe(401);
    expect((await alice.get(`/api/files/${fileId}`)).text).toBe('secret');
  });
});

describe('?meta=1 (#236)', () => {
  const song = `data:audio/mpeg;base64,${'A'.repeat(4096)}`;
  let projections;
  const recordFindProjection = (collection, method, filter, options) => {
    if (collection === 'files' && method === 'find') {
      projections.push(options?.projection);
    }
  };

  beforeAll(async () => {
    await alice.post('/api/files', {
      name: 'song.mp3',
      content: song,
      mimeType: 'audio/mpeg',
    });
  });

  beforeEach(() => {
    projections = [];
    mongoose.set('debug', recordFindProjection);
  });

  afterEach(() => mongoose.set('debug', false));

  it('leaves content in the database instead of stripping it in Node', async () => {
    const res = await alice.get('/api/files?meta=1');
    expect(res.status).toBe(200);
    expect(projections).toContainEqual({ content: 0 });
    const file = res.body.files.find((f) => f.name === 'song.mp3');
    expect(file).not.toHaveProperty('content');
  });

  it('keeps the response shape apps rely on', async () => {
    const res = await alice.get('/api/files?meta=1');
    const file = res.body.files.find((f) => f.name === 'song.mp3');
    expect(file).toEqual(
      expect.objectContaining({
        _id: expect.any(String),
        name: 'song.mp3',
        mimeType: 'audio/mpeg',
        size: Buffer.byteLength(song, 'utf8'),
        lastModified: expect.any(String),
        owner: { _id: expect.any(String), username: 'alice' },
      }),
    );
  });

  it('still returns content on the plain listing', async () => {
    const res = await alice.get('/api/files');
    const file = res.body.files.find((f) => f.name === 'song.mp3');
    expect(file.content).toBe(song);
  });
});

describe('file indexes (#236)', () => {
  it('cover both branches of the owner-or-collaborator listing', async () => {
    await File.syncIndexes();
    const keys = (await File.listIndexes()).map((index) => index.key);
    expect(keys).toContainEqual({ owner: 1, lastModified: -1 });
    expect(keys).toContainEqual({ 'collaborators.user': 1, lastModified: -1 });
  });
});

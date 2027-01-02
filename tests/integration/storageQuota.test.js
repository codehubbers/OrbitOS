// Per-user storage quota enforcement (#316), against a real MongoDB.
import http from 'http';
import { execFileSync } from 'child_process';
import path from 'path';
import { randomBytes } from 'crypto';
import mongoose from 'mongoose';
import registerHandler from '@/pages/api/auth/register';
import filesHandler from '@/pages/api/files/index';
import fileHandler from '@/pages/api/files/[id]';
import * as uploadRoute from '@/pages/api/files/upload';
import File from '@/models/File';
import dbConnect from '@/lib/mongodb';
import { LOCAL_ADMIN_ID, generateToken } from '@/lib/auth';
import { getBucket } from '@/lib/gridfs';
import { MAX_STORAGE_BYTES } from '@/lib/uploadLimits';
import {
  getUserStorageSummary,
  getUserStorageUsedBytes,
} from '@/lib/storageQuota';
import { createClient, startApiServer } from './helpers/apiServer';

const {
  backfillFileSizes,
  formatSummary,
  resolveExitCode,
} = require('../../scripts/backfill-file-sizes');

const KB = 1024;
const MB = 1024 * 1024;

let api;
const db = () => mongoose.connection.db;

async function register(username, maxStorageBytes) {
  const browser = createClient(api.url);
  const res = await browser.post('/api/auth/register', {
    username,
    email: `${username}@example.com`,
    password: `${username}-password`,
  });
  expect(res.status).toBe(201);
  if (maxStorageBytes !== undefined) {
    await setQuota(username, maxStorageBytes);
  }
  return browser;
}

async function setQuota(username, bytes) {
  await db()
    .collection('users')
    .updateOne(
      { username },
      { $set: { 'permissions.maxStorageBytes': bytes } },
    );
}

async function setMaxFileSize(username, bytes) {
  await db()
    .collection('users')
    .updateOne({ username }, { $set: { 'permissions.maxFileSize': bytes } });
}

async function userIdOf(username) {
  return (await db().collection('users').findOne({ username }))._id;
}

function binaryForm(bytes, name = 'clip.mp3', type = 'audio/mpeg') {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type }), name);
  return form;
}

const storedCounts = async () => ({
  docs: await File.countDocuments(),
  files: await db().collection('files.files').countDocuments(),
  chunks: await db().collection('files.chunks').countDocuments(),
});

async function writeGridfsBlob(name, bytes, contentType = 'image/png') {
  const upload = getBucket().openUploadStream(name, {
    metadata: { contentType },
  });
  await new Promise((resolve, reject) => {
    upload.once('error', reject);
    upload.once('finish', resolve);
    upload.end(bytes);
  });
  return upload.id;
}

function postChunkedMultipart(userId, bytes, name = 'chunked.mp3') {
  const boundary = '----OrbitQuotaBoundary316';
  const header = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="file"; filename="${name}"\r\n` +
      `Content-Type: audio/mpeg\r\n\r\n`,
  );
  const footer = Buffer.from(`\r\n--${boundary}--\r\n`);
  const { hostname, port } = new URL(api.url);

  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname,
        port,
        path: '/api/files/upload',
        method: 'POST',
        headers: {
          'content-type': `multipart/form-data; boundary=${boundary}`,
          'transfer-encoding': 'chunked',
          cookie: `token=${generateToken(userId)}`,
        },
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let body;
          try {
            body = text ? JSON.parse(text) : undefined;
          } catch {
            body = text;
          }
          resolve({ status: res.statusCode, body });
        });
      },
    );
    req.on('error', reject);
    req.write(header);
    for (let offset = 0; offset < bytes.length; offset += 16 * KB) {
      req.write(bytes.subarray(offset, offset + 16 * KB));
    }
    req.write(footer);
    req.end();
  });
}

beforeAll(async () => {
  await dbConnect();
  api = await startApiServer({
    '/api/auth/register': registerHandler,
    '/api/files/upload': uploadRoute,
    '/api/files': filesHandler,
    '/api/files/[id]': fileHandler,
  });
});

afterAll(() => api.close());

describe('storage index and summary', () => {
  it('defines { owner: 1, size: 1 } and executes a covered index scan for aggregation', async () => {
    await File.syncIndexes();
    const keys = (await File.listIndexes()).map((index) => index.key);
    expect(keys).toContainEqual({ owner: 1, size: 1 });
    expect(keys).toContainEqual({ owner: 1, lastModified: -1 });
    expect(keys).toContainEqual({ 'collaborators.user': 1, lastModified: -1 });

    const owner = await register('explain-user', 100 * KB);
    await owner.post('/api/files', { name: 'a.txt', content: 'hello' });
    const ownerId = await userIdOf('explain-user');

    const explained = await File.aggregate([
      { $match: { owner: ownerId } },
      {
        $group: {
          _id: null,
          total: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $isNumber: '$size' },
                    { $gte: ['$size', 0] },
                    { $lt: ['$size', Infinity] },
                  ],
                },
                '$size',
                0,
              ],
            },
          },
        },
      },
    ]).explain('executionStats');

    const stages = explained.stages || [];
    const cursorStage = stages[0]?.$cursor;
    const winningPlan =
      cursorStage?.queryPlanner?.winningPlan ||
      explained.queryPlanner?.winningPlan;
    const execStats = cursorStage?.executionStats || explained.executionStats;
    const winningJson = JSON.stringify(winningPlan);
    expect(winningJson).toContain('IXSCAN');
    expect(winningJson).toContain('owner_1_size_1');
    expect(execStats?.totalDocsExamined).toBe(0);
  });

  it('ignores corrupt negative, NaN, Infinity, array, and non-numeric sizes in aggregation', async () => {
    const owner = await register('corrupt-agg-user', 1000);
    const ownerId = await userIdOf('corrupt-agg-user');
    const col = db().collection('files');

    await col.insertMany([
      { name: 'valid.txt', owner: ownerId, content: 'x', size: 100 },
      { name: 'neg.txt', owner: ownerId, content: 'x', size: -50 },
      { name: 'nan.txt', owner: ownerId, content: 'x', size: NaN },
      { name: 'inf.txt', owner: ownerId, content: 'x', size: Infinity },
      { name: 'arr.txt', owner: ownerId, content: 'x', size: [123] },
      { name: 'str.txt', owner: ownerId, content: 'x', size: '999' },
      { name: 'nil.txt', owner: ownerId, content: 'x', size: null },
      { name: 'missing.txt', owner: ownerId, content: 'x' },
    ]);

    expect(await getUserStorageUsedBytes(ownerId)).toBe(100);
    expect((await owner.get('/api/files')).body.storage.usedBytes).toBe(100);
  });

  it('returns storage summary on GET /api/files and ?meta=1, omitting it on ?search=', async () => {
    const user = await register('summary-user', 50 * KB);
    const created = await user.post('/api/files', {
      name: 'hello.txt',
      content: 'hello',
    });
    expect(created.status).toBe(201);

    const plain = await user.get('/api/files');
    expect(plain.status).toBe(200);
    expect(plain.body.storage).toEqual({
      usedBytes: 5,
      quotaBytes: 50 * KB,
      remainingBytes: 50 * KB - 5,
    });

    const meta = await user.get('/api/files?meta=1');
    expect(meta.status).toBe(200);
    expect(meta.body.storage).toEqual(plain.body.storage);

    const search = await user.get('/api/files?search=hello');
    expect(search.status).toBe(200);
    expect(search.body.files).toHaveLength(1);
    expect(search.body).not.toHaveProperty('storage');
  });

  it('caps permissions.maxStorageBytes above MAX_STORAGE_BYTES', async () => {
    const user = await register('capped-user', MAX_STORAGE_BYTES * 5);
    const res = await user.get('/api/files');
    expect(res.body.storage.quotaBytes).toBe(MAX_STORAGE_BYTES);
  });

  it('supports the synthetic local-admin id with no User document', async () => {
    const summary = await getUserStorageSummary({
      _id: LOCAL_ADMIN_ID,
      permissions: { maxStorageBytes: 2048 },
    });
    expect(summary).toEqual({
      usedBytes: 0,
      quotaBytes: 2048,
      remainingBytes: 2048,
    });
  });
});

describe('quota enforcement on uploads, saves, and deletes', () => {
  it('enforces exact fit, refuses when full, and frees space on owner delete', async () => {
    const alice = await register('quota-alice', 200 * KB);

    const exact = await alice.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(200 * KB), 'full.mp3'),
    );
    expect(exact.status).toBe(201);

    const before = await storedCounts();
    const refused = await alice.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(10), 'extra.mp3'),
    );
    expect(refused.status).toBe(413);
    expect(refused.body).toEqual({
      error: 'Storage quota exceeded: 0 B remaining of 200 KB',
      quotaBytes: 200 * KB,
      usedBytes: 200 * KB,
      remainingBytes: 0,
    });
    expect(await storedCounts()).toEqual(before);

    const del = await alice.delete(`/api/files/${exact.body.file._id}`);
    expect(del.status).toBe(200);
    expect((await storedCounts()).files).toBe(before.files - 1);
    expect((await storedCounts()).chunks).toBe(before.chunks - 1);

    const afterDelete = await alice.get('/api/files');
    expect(afterDelete.body.storage).toEqual({
      usedBytes: 0,
      quotaBytes: 200 * KB,
      remainingBytes: 200 * KB,
    });

    const again = await alice.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(10 * KB), 'retry.mp3'),
    );
    expect(again.status).toBe(201);

    // Deleting a JSON-only file also frees its space.
    const note = await alice.post('/api/files', {
      name: 'note.txt',
      content: 'a'.repeat(500),
    });
    expect(note.status).toBe(201);
    expect((await alice.get('/api/files')).body.storage.usedBytes).toBe(
      10 * KB + 500,
    );
    expect(
      (await alice.delete(`/api/files/${note.body.file._id}`)).status,
    ).toBe(200);
    expect((await alice.get('/api/files')).body.storage.usedBytes).toBe(
      10 * KB,
    );
  });

  it('reports the per-file limit when maxFileSize is tighter than remaining quota', async () => {
    const user = await register('per-file-tight', 200 * KB);
    await setMaxFileSize('per-file-tight', 50 * KB);
    const res = await user.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(60 * KB), 'big.mp3'),
    );
    expect(res.status).toBe(413);
    expect(res.body.maxBytes).toBe(50 * KB);
    expect(res.body).not.toHaveProperty('quotaBytes');
    expect(res.body).not.toHaveProperty('remainingBytes');
  });

  it('refuses oversized uploads via Content-Length pre-check and chunked streaming without leaving orphans', async () => {
    const user = await register('stream-user', 100 * KB);
    const id = await userIdOf('stream-user');
    await user.post('/api/files', {
      name: 'seed.txt',
      content: 'x'.repeat(20 * KB),
    });
    const remaining = 80 * KB;

    // 1. Declared Content-Length clearly above remaining + MULTIPART_OVERHEAD.
    const beforePrecheck = await storedCounts();
    const precheck = await user.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(200 * KB), 'too-big.mp3'),
    );
    expect(precheck.status).toBe(413);
    expect(precheck.body).toEqual({
      error: 'Storage quota exceeded: 80 KB remaining of 100 KB',
      quotaBytes: 100 * KB,
      usedBytes: 20 * KB,
      remainingBytes: remaining,
    });
    expect(await storedCounts()).toEqual(beforePrecheck);

    // 2. Small overflow that passes Content-Length + MULTIPART_OVERHEAD and hits Multer.
    const beforeSmall = await storedCounts();
    const smallOverflow = await user.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(remaining + 1), 'one-over.mp3'),
    );
    expect(smallOverflow.status).toBe(413);
    expect(smallOverflow.body.remainingBytes).toBe(remaining);
    expect(await storedCounts()).toEqual(beforeSmall);

    // 3. Transfer-Encoding: chunked (no Content-Length header).
    const beforeChunked = await storedCounts();
    const chunked = await postChunkedMultipart(
      id,
      randomBytes(remaining + 1024),
    );
    expect(chunked.status).toBe(413);
    expect(chunked.body.remainingBytes).toBe(remaining);
    expect(await storedCounts()).toEqual(beforeChunked);
  });

  it('enforces decoded byte size on JSON creates and blocks malformed padding bypass and 0-byte spam when full', async () => {
    const user = await register('json-user', 1024);

    // Malformed padding never stores a negative size.
    const badPad = await user.post('/api/files', {
      name: 'pad.txt',
      content: 'data:text/plain;base64,==',
    });
    expect(badPad.status).toBe(201);
    expect(badPad.body.file.size).toBe(0);

    const fits = randomBytes(1024);
    const ok = await user.post('/api/files', {
      name: 'exact.png',
      content: `data:image/png;base64,${fits.toString('base64')}`,
      mimeType: 'image/png',
    });
    expect(ok.status).toBe(201);
    expect(ok.body.file.size).toBe(1024);

    const before = await File.countDocuments();
    for (const content of ['a', '', 'data:text/plain;base64,==']) {
      const refused = await user.post('/api/files', {
        name: 'over.txt',
        content,
      });
      expect(refused.status).toBe(413);
      expect(refused.body.remainingBytes).toBe(0);
    }
    expect(await File.countDocuments()).toBe(before);
    expect((await user.get('/api/files')).body.storage.usedBytes).toBe(1024);
  });

  it('turns off uploads, creates (even missing content), and growing overwrites when maxStorageBytes is 0', async () => {
    const user = await register('zero-user', 100);
    const created = await user.post('/api/files', {
      name: 'note.txt',
      content: 'a'.repeat(50),
    });
    expect(created.status).toBe(201);
    const fileId = created.body.file._id;

    await setQuota('zero-user', 0);
    const before = await storedCounts();

    const upload = await user.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(10)),
    );
    expect(upload.status).toBe(403);
    expect(upload.body.quotaBytes).toBe(0);

    const create = await user.post('/api/files', {
      name: 'new.txt',
      content: 'hello',
    });
    expect(create.status).toBe(403);
    expect(create.body.quotaBytes).toBe(0);

    const missingContent = await user.post('/api/files', { name: 'empty.txt' });
    expect(missingContent.status).toBe(403);
    expect(missingContent.body.quotaBytes).toBe(0);

    const grow = await user.post('/api/files', {
      id: fileId,
      content: 'a'.repeat(60),
    });
    expect(grow.status).toBe(403);
    expect(grow.body.quotaBytes).toBe(0);

    // Same-size and shrinking saves remain allowed even when quota is 0.
    const same = await user.post('/api/files', {
      id: fileId,
      content: 'b'.repeat(50),
    });
    expect(same.status).toBe(200);
    expect(same.body.file.size).toBe(50);

    const shrink = await user.post('/api/files', {
      id: fileId,
      content: 'c'.repeat(10),
    });
    expect(shrink.status).toBe(200);
    expect(shrink.body.file.size).toBe(10);
    expect(await storedCounts()).toEqual(before);
  });
});

describe('overwrites and shared files', () => {
  it('returns 400 for non-string content without altering existing size or GridFS bytes', async () => {
    const user = await register('nonstring-user', 1024);
    const created = await user.post('/api/files', {
      name: 'keep.txt',
      content: 'hello',
    });
    expect(created.status).toBe(201);

    for (const content of [null, 123, true, {}, []]) {
      const createRes = await user.post('/api/files', {
        name: 'bad.txt',
        content,
      });
      expect(createRes.status).toBe(400);

      const updateRes = await user.post('/api/files', {
        id: created.body.file._id,
        content,
      });
      expect(updateRes.status).toBe(400);
    }

    expect((await user.get('/api/files')).body.storage.usedBytes).toBe(5);
    expect((await user.get(`/api/files/${created.body.file._id}`)).text).toBe(
      'hello',
    );
  });

  it('returns 404 when overwriting a nonexistent file id', async () => {
    const user = await register('missing-id-user', 100);
    const fakeId = new mongoose.Types.ObjectId().toString();
    const res = await user.post('/api/files', { id: fakeId, content: 'x' });
    expect(res.status).toBe(404);
  });

  it('counts only the size difference on overwrite and keeps GridFS bytes on refused growth', async () => {
    const owner = await register('delta-owner', 100);
    const created = await owner.post('/api/files', {
      name: 'draft.txt',
      content: 'a'.repeat(80),
    });
    expect(created.status).toBe(201);
    const fileId = created.body.file._id;

    // 80 -> 100 (+20) fits within 20 bytes remaining.
    const grownFit = await owner.post('/api/files', {
      id: fileId,
      content: 'b'.repeat(100),
    });
    expect(grownFit.status).toBe(200);
    expect(grownFit.body.file.size).toBe(100);

    // 100 -> 101 (+1) exceeds quota and preserves previous content.
    const grownFail = await owner.post('/api/files', {
      id: fileId,
      content: 'c'.repeat(101),
    });
    expect(grownFail.status).toBe(413);
    expect(grownFail.body.remainingBytes).toBe(0);
    expect((await owner.get(`/api/files/${fileId}`)).text).toBe(
      'b'.repeat(100),
    );

    // Same-size and shrinking saves succeed even when quota is lowered below usage.
    await setQuota('delta-owner', 60);
    const same = await owner.post('/api/files', {
      id: fileId,
      content: 'z'.repeat(100),
    });
    expect(same.status).toBe(200);
    expect(same.body.file.size).toBe(100);

    const shrunk = await owner.post('/api/files', {
      id: fileId,
      content: 'd'.repeat(50),
    });
    expect(shrunk.status).toBe(200);
    expect(shrunk.body.file.size).toBe(50);

    // Refusing a growing overwrite on a GridFS file preserves the GridFS bytes.
    const gridUser = await register('delta-grid-owner', 120);
    const uploaded = await gridUser.postForm(
      '/api/files/upload',
      binaryForm(randomBytes(100), 'pic.png', 'image/png'),
    );
    expect(uploaded.status).toBe(201);
    const beforeRefuse = await storedCounts();

    const refuseGrid = await gridUser.post('/api/files', {
      id: uploaded.body.file._id,
      content: `data:image/png;base64,${randomBytes(150).toString('base64')}`,
      mimeType: 'image/png',
    });
    expect(refuseGrid.status).toBe(413);
    expect(await storedCounts()).toEqual(beforeRefuse);
    expect(
      (await gridUser.getBytes(`/api/files/${uploaded.body.file._id}`)).bytes
        .length,
    ).toBe(100);
  });

  it('counts shared files for their owner only and enforces owner quota/disabled state on collaborator edits', async () => {
    const owner = await register('share-owner', 100);
    const editor = await register('share-editor', 10 * MB);
    const viewer = await register('share-viewer', 10 * MB);
    const editorId = await userIdOf('share-editor');
    const viewerId = await userIdOf('share-viewer');

    const created = await owner.post('/api/files', {
      name: 'shared.txt',
      content: 'a'.repeat(70),
    });
    const fileId = created.body.file._id;
    await File.updateOne(
      { _id: fileId },
      {
        $push: {
          collaborators: [
            { user: editorId, permission: 'edit' },
            { user: viewerId, permission: 'view' },
          ],
        },
      },
    );

    expect((await editor.get('/api/files')).body.storage.usedBytes).toBe(0);
    expect((await owner.get('/api/files')).body.storage.usedBytes).toBe(70);

    const editOk = await editor.post('/api/files', {
      id: fileId,
      content: 'b'.repeat(90),
    });
    expect(editOk.status).toBe(200);
    expect((await owner.get('/api/files')).body.storage.usedBytes).toBe(90);
    expect((await editor.get('/api/files')).body.storage.usedBytes).toBe(0);

    const editOver = await editor.post('/api/files', {
      id: fileId,
      content: 'c'.repeat(105),
    });
    expect(editOver.status).toBe(413);
    expect(editOver.body).toEqual({
      error: "The file owner's storage quota is exceeded: 10 B remaining",
      remainingBytes: 10,
    });
    expect(editOver.body).not.toHaveProperty('quotaBytes');
    expect(editOver.body).not.toHaveProperty('usedBytes');

    // When owner sets maxStorageBytes to 0, collaborator growth returns 403.
    await setQuota('share-owner', 0);
    const editDisabled = await editor.post('/api/files', {
      id: fileId,
      content: 'd'.repeat(95),
    });
    expect(editDisabled.status).toBe(403);
    expect(editDisabled.body).toEqual({
      error: "The file owner's account does not allow storing files",
      quotaBytes: 0,
    });

    const viewAttempt = await viewer.post('/api/files', {
      id: fileId,
      content: 'x'.repeat(200),
    });
    expect(viewAttempt.status).toBe(404);
    expect(viewAttempt.body).not.toHaveProperty('remainingBytes');

    expect((await viewer.delete(`/api/files/${fileId}`)).status).toBe(200);
    expect((await owner.get('/api/files')).body.storage.usedBytes).toBe(90);
  });

  it('computes real old size when overwriting legacy files without size (data URL and GridFS)', async () => {
    const user = await register('legacy-user', 200);
    const ownerId = await userIdOf('legacy-user');

    const oldBytes = randomBytes(150);
    const legacyDoc = await File.create({
      name: 'legacy.png',
      owner: ownerId,
      mimeType: 'image/png',
      content: `data:image/png;base64,${oldBytes.toString('base64')}`,
    });

    const newBytes = randomBytes(180);
    const res = await user.post('/api/files', {
      id: legacyDoc._id.toString(),
      content: `data:image/png;base64,${newBytes.toString('base64')}`,
      mimeType: 'image/png',
    });
    expect(res.status).toBe(200);
    expect(res.body.file.size).toBe(180);

    const gridId = await writeGridfsBlob('legacy-grid.png', randomBytes(100));
    const gridDoc = await File.create({
      name: 'legacy-grid.png',
      owner: ownerId,
      mimeType: 'image/png',
      content: '',
      gridfsId: gridId,
    });
    const beforeGrid = await storedCounts();
    const smaller = await user.post('/api/files', {
      id: gridDoc._id.toString(),
      content: `data:image/png;base64,${randomBytes(80).toString('base64')}`,
      mimeType: 'image/png',
    });
    expect(smaller.status).toBe(200);
    expect(smaller.body.file.size).toBe(80);
    expect(smaller.body.file.gridfsId).toBeUndefined();
    expect((await storedCounts()).files).toBe(beforeGrid.files - 1);
  });

  it('includes uncounted legacy old size in effective usage on positive growth for owners and collaborators (inline and GridFS)', async () => {
    // Mixed modern + legacy inline boundary: quota 100, accounted 60, legacy 30.
    // Growing legacy 30 -> 50 would push actual usage to 110 (> 100): must return 413.
    const owner = await register('mixed-legacy-owner', 100);
    const editor = await register('mixed-legacy-editor', 500);
    const ownerId = await userIdOf('mixed-legacy-owner');
    const editorId = await userIdOf('mixed-legacy-editor');

    expect(
      (
        await owner.post('/api/files', {
          name: 'modern.txt',
          content: 'a'.repeat(60),
        })
      ).status,
    ).toBe(201);

    const legacyInline = await File.create({
      name: 'legacy-inline.txt',
      owner: ownerId,
      content: 'b'.repeat(30),
      collaborators: [{ user: editorId, permission: 'edit' }],
    });

    // Owner tries 30 -> 50 (total would be 110 > 100): rejected with effective usage 90 / 10 remaining.
    const ownerOver = await owner.post('/api/files', {
      id: legacyInline._id.toString(),
      content: 'c'.repeat(50),
    });
    expect(ownerOver.status).toBe(413);
    expect(ownerOver.body).toEqual({
      error: 'Storage quota exceeded: 10 B remaining of 100 B',
      quotaBytes: 100,
      usedBytes: 90,
      remainingBytes: 10,
    });

    // Collaborator tries 30 -> 50: rejected and omits owner usedBytes/quotaBytes.
    const collabOver = await editor.post('/api/files', {
      id: legacyInline._id.toString(),
      content: 'c'.repeat(50),
    });
    expect(collabOver.status).toBe(413);
    expect(collabOver.body).toEqual({
      error: "The file owner's storage quota is exceeded: 10 B remaining",
      remainingBytes: 10,
    });
    expect(collabOver.body).not.toHaveProperty('usedBytes');
    expect(collabOver.body).not.toHaveProperty('quotaBytes');

    // Exact boundary fit (30 -> 40, total = 60 + 40 = 100) succeeds for collaborator.
    const collabFit = await editor.post('/api/files', {
      id: legacyInline._id.toString(),
      content: 'd'.repeat(40),
    });
    expect(collabFit.status).toBe(200);
    expect(collabFit.body.file.size).toBe(40);
    expect((await owner.get('/api/files')).body.storage.usedBytes).toBe(100);

    // Mixed modern + legacy GridFS file: quota 100, accounted 60, legacy GridFS 30.
    const gridOwner = await register('mixed-grid-owner', 100);
    const gridOwnerId = await userIdOf('mixed-grid-owner');
    expect(
      (
        await gridOwner.post('/api/files', {
          name: 'modern.txt',
          content: 'a'.repeat(60),
        })
      ).status,
    ).toBe(201);

    const gridId = await writeGridfsBlob('legacy.bin', randomBytes(30));
    const legacyGrid = await File.create({
      name: 'legacy.bin',
      owner: gridOwnerId,
      mimeType: 'image/png',
      content: '',
      gridfsId: gridId,
    });

    const beforeGrid = await storedCounts();
    const gridOver = await gridOwner.post('/api/files', {
      id: legacyGrid._id.toString(),
      content: 'x'.repeat(50),
    });
    expect(gridOver.status).toBe(413);
    expect(gridOver.body.usedBytes).toBe(90);
    expect(gridOver.body.remainingBytes).toBe(10);
    // Refused overwrite must keep GridFS bytes intact.
    expect((await storedCounts()).files).toBe(beforeGrid.files);

    // Shrinking and same-size overwrites remain allowed even if accounted + legacy > quota.
    expect(
      (
        await gridOwner.post('/api/files', {
          name: 'extra.txt',
          content: 'e'.repeat(20),
        })
      ).status,
    ).toBe(201); // accounted = 80, plus 30 legacy = 110 > 100
    const sameSize = await gridOwner.post('/api/files', {
      id: legacyGrid._id.toString(),
      content: 's'.repeat(30),
    });
    expect(sameSize.status).toBe(200);
    expect(sameSize.body.file.size).toBe(30);
  });

  it('resolves decoded base64, GridFS, corrupt, and unknown sizes consistently on GET /api/files?meta=1', async () => {
    const user = await register('meta-legacy-user', 10 * MB);
    const ownerId = await userIdOf('meta-legacy-user');
    const col = db().collection('files');

    const gridId = await writeGridfsBlob(
      'track.mp3',
      randomBytes(2048),
      'audio/mpeg',
    );
    const bigBytes = randomBytes(MB);

    await col.insertMany([
      {
        name: 'small-b64.txt',
        owner: ownerId,
        content: 'data:text/plain;base64,QUJD', // 3 decoded bytes (27 raw chars)
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'large-b64.png',
        owner: ownerId,
        content: `data:image/png;base64,${bigBytes.toString('base64')}`,
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'wrapped-b64.txt',
        owner: ownerId,
        content: 'data:text/plain;base64,QU\nJD\r\n', // 3 decoded bytes
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'bad-b64.txt',
        owner: ownerId,
        content: 'data:text/plain;base64,QU!JD', // non-base64 char -> null
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'empty-mime.txt',
        owner: ownerId,
        content: 'data:;base64,AAAA', // 17 UTF-8 bytes
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'neg-size.txt',
        owner: ownerId,
        content: 'café', // 5 UTF-8 bytes
        size: -10,
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'nan-size.txt',
        owner: ownerId,
        content: 'hello', // 5 UTF-8 bytes
        size: Number.NaN,
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'inf-size.txt',
        owner: ownerId,
        content: 'world!', // 6 UTF-8 bytes
        size: Number.POSITIVE_INFINITY,
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'legacy-grid.mp3',
        owner: ownerId,
        content: '',
        gridfsId: gridId,
        collaborators: [],
        lastModified: new Date(),
      },
      {
        name: 'orphan-grid.mp3',
        owner: ownerId,
        content: '',
        gridfsId: new mongoose.Types.ObjectId(),
        collaborators: [],
        lastModified: new Date(),
      },
    ]);

    const res = await user.get('/api/files?meta=1');
    expect(res.status).toBe(200);
    const byName = Object.fromEntries(res.body.files.map((f) => [f.name, f]));

    expect(byName['small-b64.txt'].size).toBe(3);
    expect(byName['large-b64.png'].size).toBe(MB);
    expect(byName['wrapped-b64.txt'].size).toBe(3);
    expect(byName['bad-b64.txt'].size).toBeNull();
    expect(byName['empty-mime.txt'].size).toBe(17);
    expect(byName['neg-size.txt'].size).toBe(5);
    expect(byName['nan-size.txt'].size).toBe(5);
    expect(byName['inf-size.txt'].size).toBe(6);
    expect(byName['legacy-grid.mp3'].size).toBe(2048);
    expect(byName['orphan-grid.mp3'].size).toBeNull();
    for (const file of res.body.files) {
      expect(file).not.toHaveProperty('content');
    }
  });
});

describe('backfillFileSizes migration', () => {
  it('supports dry-run, repairs missing and corrupt sizes, guards concurrent saves, updates GET /api/files usage, and is idempotent', async () => {
    const ownerClient = await register('backfill-owner', 10 * KB);
    const owner = await userIdOf('backfill-owner');
    const col = db().collection('files');

    // Clean only this test's collections cleanly (including GridFS files/chunks).
    await col.deleteMany({});
    await db().collection('files.files').deleteMany({});
    await db().collection('files.chunks').deleteMany({});

    const rawBytes = randomBytes(500);
    const gridId = await writeGridfsBlob(
      'grid.mp3',
      randomBytes(777),
      'audio/mpeg',
    );

    const plain = await col.insertOne({
      name: 'plain.txt',
      owner,
      content: 'café 🚀', // 5 + 1 + 4 = 10 UTF-8 bytes
    });
    const dataUrl = await col.insertOne({
      name: 'pic.png',
      owner,
      content: `data:image/png;base64,${rawBytes.toString('base64')}`,
    });
    const grid = await col.insertOne({
      name: 'grid.mp3',
      owner,
      content: '',
      gridfsId: gridId,
    });
    const empty = await col.insertOne({ name: 'empty.txt', owner });
    const orphanGrid = await col.insertOne({
      name: 'orphan.png',
      owner,
      content: '',
      gridfsId: new mongoose.Types.ObjectId(),
    });
    const untouched = await col.insertOne({
      name: 'already.txt',
      owner,
      content: 'ignored',
      size: 42,
    });
    const negSize = await col.insertOne({
      name: 'neg.txt',
      owner,
      content: 'abc',
      size: -5,
    });
    const nullSize = await col.insertOne({
      name: 'null.txt',
      owner,
      content: 'ab',
      size: null,
    });
    const strSize = await col.insertOne({
      name: 'str.txt',
      owner,
      content: 'abcd',
      size: 'bad',
    });
    const nanSize = await col.insertOne({
      name: 'nan.txt',
      owner,
      content: 'abcde',
      size: NaN,
    });
    const infSize = await col.insertOne({
      name: 'inf.txt',
      owner,
      content: 'abcdef',
      size: Infinity,
    });
    const arrSize = await col.insertOne({
      name: 'arr.txt',
      owner,
      content: 'z',
      size: [123],
    });
    const badPad = await col.insertOne({
      name: 'pad.txt',
      owner,
      content: 'data:text/plain;base64,==',
    });
    const emptyMime = await col.insertOne({
      name: 'empty-mime.txt',
      owner,
      content: 'data:;base64,AAAA', // 17 raw UTF-8 bytes
    });

    // Before backfill, only the valid size (42) counts.
    expect((await ownerClient.get('/api/files')).body.storage.usedBytes).toBe(
      42,
    );

    const logs = [];
    const log = (line) => logs.push(line);

    const dry = await backfillFileSizes(db(), { dryRun: true, log });
    expect(dry).toEqual({
      found: 12,
      updated: 0,
      bytes: 0,
      skipped: 0,
      unresolved: 1,
    });
    expect(formatSummary(dry, { dryRun: true })).toContain('1 unresolved');
    expect(resolveExitCode(dry, { strict: false })).toBe(0);
    expect(resolveExitCode(dry, { strict: true })).toBe(1);
    expect((await col.findOne({ _id: plain.insertedId })).size).toBeUndefined();

    const expectedBytes = 10 + 500 + 777 + 0 + 3 + 2 + 4 + 5 + 6 + 1 + 0 + 17;
    const real = await backfillFileSizes(db(), { log });
    expect(real).toEqual({
      found: 12,
      updated: 12,
      bytes: expectedBytes,
      skipped: 0,
      unresolved: 1,
    });
    expect(formatSummary(real)).toContain('1 unresolved');

    expect((await col.findOne({ _id: plain.insertedId })).size).toBe(10);
    expect((await col.findOne({ _id: dataUrl.insertedId })).size).toBe(500);
    expect((await col.findOne({ _id: grid.insertedId })).size).toBe(777);
    expect((await col.findOne({ _id: empty.insertedId })).size).toBe(0);
    expect((await col.findOne({ _id: negSize.insertedId })).size).toBe(3);
    expect((await col.findOne({ _id: nullSize.insertedId })).size).toBe(2);
    expect((await col.findOne({ _id: strSize.insertedId })).size).toBe(4);
    expect((await col.findOne({ _id: nanSize.insertedId })).size).toBe(5);
    expect((await col.findOne({ _id: infSize.insertedId })).size).toBe(6);
    expect((await col.findOne({ _id: arrSize.insertedId })).size).toBe(1);
    expect((await col.findOne({ _id: badPad.insertedId })).size).toBe(0);
    expect((await col.findOne({ _id: emptyMime.insertedId })).size).toBe(17);
    expect((await col.findOne({ _id: untouched.insertedId })).size).toBe(42);
    expect(
      (await col.findOne({ _id: orphanGrid.insertedId })).size,
    ).toBeUndefined();

    // After backfill, GET /api/files reflects the full real usage.
    expect((await ownerClient.get('/api/files')).body.storage.usedBytes).toBe(
      42 + expectedBytes,
    );

    // Concurrent-save guard: if a doc changes before updateOne runs, count as skipped (not unresolved).
    const racingDoc = await col.insertOne({
      name: 'race.txt',
      owner,
      content: 'old',
    });
    const realUpdateOne = col.updateOne.bind(col);
    const fakeDb = {
      collection: (name) => {
        const target = db().collection(name);
        if (name !== 'files') return target;
        return {
          find: target.find.bind(target),
          updateOne: async (filter, update) => {
            await realUpdateOne(
              { _id: racingDoc.insertedId },
              { $set: { content: 'newer-save', size: 10 } },
            );
            return realUpdateOne(filter, update);
          },
        };
      },
    };
    const raced = await backfillFileSizes(fakeDb, { log });
    expect(raced).toEqual({
      found: 1,
      updated: 0,
      bytes: 0,
      skipped: 1,
      unresolved: 1,
    });
    expect((await col.findOne({ _id: racingDoc.insertedId })).size).toBe(10);

    // Second run finds nothing left to update (only the unresolved GridFS ref).
    const repeat = await backfillFileSizes(db(), { log });
    expect(repeat).toEqual({
      found: 0,
      updated: 0,
      bytes: 0,
      skipped: 0,
      unresolved: 1,
    });

    // CLI --strict exits 1 while unresolved GridFS references remain, and 0 once cleaned up.
    const scriptPath = path.resolve(
      process.cwd(),
      'scripts/backfill-file-sizes.js',
    );
    let strictError;
    try {
      execFileSync(process.execPath, [scriptPath, '--dry-run', '--strict'], {
        env: { ...process.env, MONGODB_URI: process.env.MONGODB_URI },
        encoding: 'utf8',
      });
    } catch (error) {
      strictError = error;
    }
    expect(strictError).toBeDefined();
    expect(strictError.status).toBe(1);
    expect(strictError.stderr).toContain(
      '1 file(s) have missing or invalid GridFS metadata',
    );

    await col.deleteOne({ _id: orphanGrid.insertedId });
    const cleanOut = execFileSync(
      process.execPath,
      [scriptPath, '--dry-run', '--strict'],
      {
        env: { ...process.env, MONGODB_URI: process.env.MONGODB_URI },
        encoding: 'utf8',
      },
    );
    expect(cleanOut).toContain('0 unresolved');
  });
});

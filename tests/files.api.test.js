import fileHandler, {
  getSafeMimeType,
  parseRange,
} from '@/pages/api/files/[id]';
import filesHandler, {
  getContentByteSize,
  isValidMimeType,
} from '@/pages/api/files/index';
import File from '@/models/File';
import User from '@/models/User';
import { getBucket } from '@/lib/gridfs';
import { LEGACY_INLINE_SIZE_EXPR } from '@/lib/storageQuota';
import { AuthError } from '@/lib/authErrors';

jest.mock('mongoose', () => ({
  __esModule: true,
  default: {
    Types: {
      ObjectId: Object.assign(
        jest.fn(function ObjectId(value) {
          this.value = value;
          this.toString = () => String(value);
        }),
        { isValid: jest.fn(() => false) },
      ),
    },
  },
}));
jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
// GridFS streaming is covered against a real MongoDB in
// tests/integration/gridfs.test.js; these files have no gridfsId.
jest.mock('@/lib/gridfs', () => ({
  getBucket: jest.fn(),
  deleteStoredBytes: jest.fn(),
}));
jest.mock('@/lib/auth', () => ({
  verifyToken: jest.fn().mockResolvedValue({ _id: 'user-1' }),
}));
jest.mock('@/models/File', () => {
  const File = jest.fn();
  File.find = jest.fn();
  File.findById = jest.fn();
  File.findOne = jest.fn();
  File.findOneAndUpdate = jest.fn();
  File.aggregate = jest.fn().mockResolvedValue([]);
  return { __esModule: true, default: File };
});
jest.mock('@/models/User', () => ({
  __esModule: true,
  default: { findById: jest.fn() },
}));

function createResponse() {
  const res = {
    headers: {},
    status: jest.fn().mockReturnThis(),
    json: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
    end: jest.fn().mockReturnThis(),
    setHeader: jest.fn((name, value) => {
      res.headers[name.toLowerCase()] = value;
    }),
  };
  return res;
}

const FILE_ID = '6b0682d5ed108c432cf4685d';
const audioBytes = Buffer.from('0123456789');
const audioDataUrl = `data:audio/mpeg;base64,${audioBytes.toString('base64')}`;

describe('getSafeMimeType', () => {
  it('allows audio and raster images inline', () => {
    expect(getSafeMimeType('audio/mpeg')).toBe('audio/mpeg');
    expect(getSafeMimeType('audio/ogg; codecs=opus')).toBe('audio/ogg');
    expect(getSafeMimeType('image/png')).toBe('image/png');
  });

  it('downgrades executable types to plain text', () => {
    for (const type of [
      'text/html',
      'image/svg+xml',
      'application/javascript',
      'application/xhtml+xml',
      '',
      undefined,
    ]) {
      expect(getSafeMimeType(type)).toBe('text/plain; charset=utf-8');
    }
  });
});

describe('parseRange', () => {
  it('parses open, closed and suffix ranges', () => {
    expect(parseRange('bytes=0-', 10)).toEqual({ start: 0, end: 9 });
    expect(parseRange('bytes=2-5', 10)).toEqual({ start: 2, end: 5 });
    expect(parseRange('bytes=-3', 10)).toEqual({ start: 7, end: 9 });
    expect(parseRange('bytes=4-999', 10)).toEqual({ start: 4, end: 9 });
  });

  it('rejects unsatisfiable or malformed ranges', () => {
    expect(parseRange('bytes=10-', 10)).toBeNull();
    expect(parseRange('bytes=5-2', 10)).toBeNull();
    expect(parseRange('bytes=-', 10)).toBeNull();
    expect(parseRange('items=0-1', 10)).toBeNull();
  });
});

describe('GET /api/files/:id', () => {
  beforeEach(() => jest.clearAllMocks());

  it('streams stored audio with its real type', async () => {
    File.findOne.mockResolvedValue({ content: audioDataUrl });
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: FILE_ID }, headers: {} },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.headers['content-type']).toBe('audio/mpeg');
    expect(res.headers['accept-ranges']).toBe('bytes');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.send.mock.calls[0][0].equals(audioBytes)).toBe(true);
  });

  it('only looks up files the user owns or collaborates on', async () => {
    File.findOne.mockResolvedValue(null);
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: FILE_ID }, headers: {} },
      res,
    );

    expect(File.findOne).toHaveBeenCalledWith({
      _id: FILE_ID,
      $or: [{ owner: 'user-1' }, { 'collaborators.user': 'user-1' }],
    });
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it('answers Range requests with 206 so seeking works', async () => {
    File.findOne.mockResolvedValue({ content: audioDataUrl });
    const res = createResponse();
    await fileHandler(
      {
        method: 'GET',
        query: { id: FILE_ID },
        headers: { range: 'bytes=2-5' },
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(206);
    expect(res.headers['content-range']).toBe('bytes 2-5/10');
    expect(res.send.mock.calls[0][0].toString()).toBe('2345');
  });

  it('returns 416 for unsatisfiable ranges', async () => {
    File.findOne.mockResolvedValue({ content: audioDataUrl });
    const res = createResponse();
    await fileHandler(
      {
        method: 'GET',
        query: { id: FILE_ID },
        headers: { range: 'bytes=50-' },
      },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(416);
  });

  it('never serves stored HTML as HTML (stored XSS)', async () => {
    const html = Buffer.from('<script>alert(1)</script>').toString('base64');
    File.findOne.mockResolvedValue({
      content: `data:text/html;base64,${html}`,
    });
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: FILE_ID }, headers: {} },
      res,
    );

    expect(res.headers['content-type']).toBe('text/plain; charset=utf-8');
    expect(res.headers['content-disposition']).toBe('attachment');
    expect(res.headers['content-security-policy']).toContain('sandbox');
  });

  it('ignores a spoofed mimeType on plain-text files', async () => {
    File.findOne.mockResolvedValue({
      content: '<img src=x onerror=alert(1)>',
      mimeType: 'text/html',
    });
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: FILE_ID }, headers: {} },
      res,
    );
    expect(res.headers['content-type']).toBe('text/plain; charset=utf-8');
  });

  it('returns 401 instead of crashing when not signed in', async () => {
    const { verifyToken } = jest.requireMock('@/lib/auth');
    verifyToken.mockRejectedValueOnce(new AuthError('No token provided'));
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: FILE_ID }, headers: {} },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 503 when the database is down, not 401', async () => {
    jest
      .requireMock('@/lib/mongodb')
      .default.mockRejectedValueOnce(new Error('no server'));
    jest.spyOn(console, 'error').mockImplementationOnce(() => {});
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: FILE_ID }, headers: {} },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(503);
  });

  it('returns 404 for malformed ids without querying MongoDB', async () => {
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: '{"$ne":null}' }, headers: {} },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(404);
    expect(File.findOne).not.toHaveBeenCalled();
  });

  it('rejects non-string ids', async () => {
    const res = createResponse();
    await fileHandler(
      { method: 'GET', query: { id: ['a', 'b'] }, headers: {} },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(File.findOne).not.toHaveBeenCalled();
  });
});

describe('POST /api/files mimeType validation', () => {
  it('accepts normal mime types', () => {
    expect(isValidMimeType('audio/mpeg')).toBe(true);
    expect(isValidMimeType('audio/x-m4a')).toBe(true);
  });

  it('rejects header injection and non-strings', () => {
    expect(isValidMimeType('audio/mpeg\r\nSet-Cookie: x=1')).toBe(false);
    expect(isValidMimeType('text/html; charset=utf-8')).toBe(false);
    expect(isValidMimeType({ $ne: null })).toBe(false);
    expect(isValidMimeType('a'.repeat(200) + '/b')).toBe(false);
  });

  it('returns 400 for an invalid mimeType', async () => {
    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        query: {},
        headers: {},
        body: { name: 'x.mp3', content: 'x', mimeType: '<script>' },
      },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(400);
  });
});

describe('GET /api/files error handling', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns 503 instead of crashing when the database is unavailable', async () => {
    const dbConnect = jest.requireMock('@/lib/mongodb').default;
    dbConnect.mockRejectedValueOnce(new Error('connect ECONNREFUSED'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = createResponse();
    await filesHandler({ method: 'GET', query: {}, headers: {} }, res);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      error: 'File storage is unavailable',
    });
  });

  it('returns 401 instead of crashing when not signed in', async () => {
    const { verifyToken } = jest.requireMock('@/lib/auth');
    verifyToken.mockRejectedValueOnce(new AuthError('No token provided'));
    const res = createResponse();
    await filesHandler({ method: 'GET', query: {}, headers: {} }, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('returns 500, not 401, when verifying the session hits a DB error', async () => {
    const { verifyToken } = jest.requireMock('@/lib/auth');
    verifyToken.mockRejectedValueOnce(new Error('MongoNetworkError'));
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const res = createResponse();
    await filesHandler({ method: 'GET', query: {}, headers: {} }, res);
    expect(res.status).toHaveBeenCalledWith(500);
  });
});

describe('POST /api/files id validation', () => {
  it('rejects a file id that is not an ObjectId string', async () => {
    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: { $ne: null }, content: 'x' },
        headers: {},
      },
      res,
    );
    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({ error: 'Invalid file id' });
  });
});

describe('POST /api/files update permission', () => {
  beforeEach(() => jest.clearAllMocks());

  it('requires the edit permission on the same collaborator entry before reading quota', async () => {
    File.findOne.mockReturnValueOnce({
      select: jest.fn(() => ({ lean: jest.fn().mockResolvedValueOnce(null) })),
    });
    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: FILE_ID, content: 'changed' },
        headers: {},
      },
      res,
    );

    const [filter] = File.findOne.mock.calls[0];
    expect(filter).toEqual({
      _id: FILE_ID,
      $or: [
        { owner: 'user-1' },
        {
          collaborators: {
            $elemMatch: { user: 'user-1', permission: 'edit' },
          },
        },
      ],
    });
    expect(File.aggregate).not.toHaveBeenCalled();
    expect(User.findById).not.toHaveBeenCalled();
    expect(File.findOneAndUpdate).not.toHaveBeenCalled();
    expect(res.status).toHaveBeenCalledWith(404);
  });

  it("omits owner total and usage when a collaborator hits the owner's quota", async () => {
    File.findOne.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({
          _id: FILE_ID,
          owner: 'owner-2',
          size: 10,
        }),
      })),
    });
    User.findById.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({
          _id: 'owner-2',
          permissions: { maxStorageBytes: 100 },
        }),
      })),
    });
    File.aggregate.mockResolvedValueOnce([{ _id: null, total: 95 }]);

    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: FILE_ID, content: 'a'.repeat(20) },
        headers: {},
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(413);
    expect(res.json).toHaveBeenCalledWith({
      error: "The file owner's storage quota is exceeded: 5 B remaining",
      remainingBytes: 5,
    });
    expect(File.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('stores updated byte size when content changes', async () => {
    File.findOne.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({
          _id: FILE_ID,
          owner: 'user-1',
          size: 10,
          lastModified: new Date('2026-01-01T00:00:00Z'),
        }),
      })),
    });
    File.findOneAndUpdate.mockResolvedValueOnce({ _id: FILE_ID });
    File.findById.mockResolvedValueOnce({ _id: FILE_ID });
    const audioBytes = Buffer.from('ID3-test-audio');
    const audioDataUrl = `data:audio/mpeg;base64,${audioBytes.toString('base64')}`;

    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: FILE_ID, content: 'héllo' },
        headers: {},
      },
      res,
    );

    const [, update] = File.findOneAndUpdate.mock.calls[0];
    expect(update.$set.size).toBe(Buffer.byteLength('héllo', 'utf8'));
    expect(getContentByteSize(audioDataUrl)).toBe(audioBytes.length);
    expect(getContentByteSize(undefined)).toBe(0);
    expect(res.json).toHaveBeenCalledWith({
      message: 'File saved',
      file: { _id: FILE_ID },
    });
  });

  it('backfills byte size on GET /api/files?meta=1 for legacy files without size', async () => {
    const lean = jest.fn().mockResolvedValueOnce([
      { _id: FILE_ID, name: 'legacy.txt' },
      { _id: '6b0682d5ed108c432cf4685e', name: 'modern.txt', size: 42 },
    ]);
    const select = jest.fn(() => ({ lean }));
    const populate = jest.fn(() => ({ select }));
    File.find.mockReturnValueOnce({ populate });
    // First call is getUserStorageSummary(); second is legacy size backfill.
    File.aggregate
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ _id: FILE_ID, size: 128 }]);

    const res = createResponse();
    await filesHandler(
      { method: 'GET', query: { meta: '1' }, headers: {} },
      res,
    );

    expect(select).toHaveBeenCalledWith('-content');
    expect(File.aggregate).toHaveBeenCalledWith([
      {
        $match: {
          _id: { $in: [expect.objectContaining({ value: FILE_ID })] },
        },
      },
      { $project: { size: LEGACY_INLINE_SIZE_EXPR } },
    ]);
    expect(res.json).toHaveBeenCalledWith({
      files: [
        { _id: FILE_ID, name: 'legacy.txt', size: 128 },
        { _id: '6b0682d5ed108c432cf4685e', name: 'modern.txt', size: 42 },
      ],
      storage: expect.objectContaining({ usedBytes: 0 }),
    });
  });

  it('rejects negative/non-finite sizes on GET /api/files?meta=1 and resolves GridFS or unknown null sizes', async () => {
    const gridFoundId = '6b0682d5ed108c432cf4685a';
    const gridMissingId = '6b0682d5ed108c432cf4685b';
    const negInlineId = '6b0682d5ed108c432cf4685c';
    const badBase64Id = '6b0682d5ed108c432cf4685d';
    const gridDocId1 = '6b0682d5ed108c432cf46851';
    const gridDocId2 = '6b0682d5ed108c432cf46852';

    const lean = jest.fn().mockResolvedValueOnce([
      { _id: negInlineId, name: 'neg.txt', size: -5 },
      { _id: badBase64Id, name: 'bad-b64.txt', size: Number.NaN },
      {
        _id: gridDocId1,
        name: 'grid-ok.mp3',
        gridfsId: gridFoundId,
        size: Number.POSITIVE_INFINITY,
      },
      { _id: gridDocId2, name: 'grid-missing.mp3', gridfsId: gridMissingId },
    ]);
    const select = jest.fn(() => ({ lean }));
    const populate = jest.fn(() => ({ select }));
    File.find.mockReturnValueOnce({ populate });

    getBucket.mockReturnValueOnce({
      find: jest.fn(() => ({
        toArray: jest
          .fn()
          .mockResolvedValueOnce([{ _id: gridFoundId, length: 4096 }]),
      })),
    });
    File.aggregate.mockResolvedValueOnce([]).mockResolvedValueOnce([
      { _id: negInlineId, size: 12 },
      { _id: badBase64Id, size: null },
    ]);

    const res = createResponse();
    await filesHandler(
      { method: 'GET', query: { meta: '1' }, headers: {} },
      res,
    );

    expect(res.json).toHaveBeenCalledWith({
      files: [
        { _id: negInlineId, name: 'neg.txt', size: 12 },
        { _id: badBase64Id, name: 'bad-b64.txt', size: null },
        {
          _id: gridDocId1,
          name: 'grid-ok.mp3',
          gridfsId: gridFoundId,
          size: 4096,
        },
        {
          _id: gridDocId2,
          name: 'grid-missing.mp3',
          gridfsId: gridMissingId,
          size: null,
        },
      ],
      storage: expect.objectContaining({ usedBytes: 0 }),
    });
  });

  it('returns 400 when POST /api/files receives a missing or non-object body', async () => {
    for (const body of [undefined, null, 'raw', []]) {
      const res = createResponse();
      await filesHandler({ method: 'POST', body, headers: {} }, res);
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({ error: 'Invalid request body' });
    }
  });

  it('returns 404 when a legacy file disappears before its content is read', async () => {
    File.findOne.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({
          _id: FILE_ID,
          owner: 'user-1',
        }),
      })),
    });
    File.findById.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce(null),
      })),
    });

    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: FILE_ID, content: 'updated' },
        headers: {},
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(404);
    expect(File.aggregate).not.toHaveBeenCalled();
    expect(File.findOneAndUpdate).not.toHaveBeenCalled();
  });

  it('returns 409 when a concurrent overwrite changes the file before update', async () => {
    File.findOne
      .mockReturnValueOnce({
        select: jest.fn(() => ({
          lean: jest.fn().mockResolvedValueOnce({
            _id: FILE_ID,
            owner: 'user-1',
            size: 100,
            lastModified: new Date('2026-01-01T00:00:00Z'),
          }),
        })),
      })
      .mockReturnValueOnce({
        select: jest.fn(() => ({
          lean: jest.fn().mockResolvedValueOnce({ _id: FILE_ID }),
        })),
      });
    File.findOneAndUpdate.mockResolvedValueOnce(null);

    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: FILE_ID, content: 'a'.repeat(50) },
        headers: {},
      },
      res,
    );

    expect(res.status).toHaveBeenCalledWith(409);
    expect(res.json).toHaveBeenCalledWith({
      error: 'File changed while saving; please try again',
    });
  });

  it('sets Cache-Control: private, no-store on GET /api/files', async () => {
    File.find = jest.fn().mockReturnValueOnce({
      populate: jest.fn().mockResolvedValueOnce([]),
    });
    const res = createResponse();
    await filesHandler({ method: 'GET', query: {}, headers: {} }, res);
    expect(res.headers['cache-control']).toBe('private, no-store');
  });

  it('rejects non-string content on POST /api/files with 400', async () => {
    for (const content of [null, 123, true, {}, []]) {
      const res = createResponse();
      await filesHandler(
        {
          method: 'POST',
          body: { name: 'bad.txt', content },
          headers: {},
        },
        res,
      );
      expect(res.status).toHaveBeenCalledWith(400);
      expect(res.json).toHaveBeenCalledWith({
        error: 'File content must be a string',
      });
    }
  });

  it('guards lastModified, size, and gridfsId on legacy overwrite updates', async () => {
    File.findOne.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({
          _id: FILE_ID,
          owner: 'user-1',
        }),
      })),
    });
    File.findById.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({ content: 'abc' }),
      })),
    });
    File.findOneAndUpdate.mockResolvedValueOnce(null);
    File.findOne.mockReturnValueOnce({
      select: jest.fn(() => ({
        lean: jest.fn().mockResolvedValueOnce({ _id: FILE_ID }),
      })),
    });

    const res = createResponse();
    await filesHandler(
      {
        method: 'POST',
        body: { id: FILE_ID, content: 'x' },
        headers: {},
      },
      res,
    );

    const [filter] = File.findOneAndUpdate.mock.calls[0];
    expect(filter.$and).toEqual(
      expect.arrayContaining([
        { lastModified: { $exists: false } },
        { size: { $exists: false } },
        { gridfsId: { $exists: false } },
      ]),
    );
    expect(res.status).toHaveBeenCalledWith(409);
  });
});

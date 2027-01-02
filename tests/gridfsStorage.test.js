import { EventEmitter } from 'events';
import { PassThrough } from 'stream';
import { gridfsStorage } from '@/lib/gridfs';

jest.mock('mongoose', () => {
  const mockDelete = jest.fn();
  const mockOpenUploadStream = jest.fn();
  const GridFSBucket = jest.fn(() => ({
    delete: mockDelete,
    openUploadStream: mockOpenUploadStream,
  }));
  return {
    __esModule: true,
    default: {
      connection: { db: {} },
      mongo: { GridFSBucket },
      Types: { ObjectId: jest.fn((v) => v) },
    },
    __mocks: { mockDelete, mockOpenUploadStream, GridFSBucket },
  };
});

describe('gridfsStorage error cleanup', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('catches cleanup failures without unhandled rejections and preserves the original upload error', async () => {
    const uploadStream = new EventEmitter();
    uploadStream.id = '6b0682d5ed108c432cf4685d';
    uploadStream.destroy = jest.fn();

    const uploadError = new Error('upload stream aborted');
    const cleanupError = new Error('gridfs delete failed');

    const { mockDelete, mockOpenUploadStream } =
      jest.requireMock('mongoose').__mocks;
    mockOpenUploadStream.mockReturnValueOnce(uploadStream);
    mockDelete.mockRejectedValueOnce(cleanupError);

    const unhandled = [];
    const onUnhandled = (reason) => unhandled.push(reason);
    process.on('unhandledRejection', onUnhandled);
    const consoleError = jest
      .spyOn(console, 'error')
      .mockImplementation(() => {});

    try {
      const storage = gridfsStorage();
      const input = new PassThrough();
      input.pipe = jest.fn();

      const callbackError = await new Promise((resolve) => {
        storage._handleFile(
          {},
          { originalname: 'clip.mp3', mimetype: 'audio/mpeg', stream: input },
          (err) => resolve(err),
        );
        uploadStream.emit('error', uploadError);
      });

      // Flush macrotask queue so Node would deliver any unhandledRejection.
      await new Promise((resolve) => setTimeout(resolve, 20));

      expect(callbackError).toBe(uploadError);
      expect(unhandled).toEqual([]);
      expect(consoleError).toHaveBeenCalledWith(
        'GridFS upload: could not remove partial bytes:',
        'gridfs delete failed',
      );
    } finally {
      process.off('unhandledRejection', onUnhandled);
      consoleError.mockRestore();
    }
  });
});

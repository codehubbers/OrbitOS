import { openDB } from 'idb';
import {
  cacheDriveFiles,
  clearDriveCache,
  getCachedDriveFiles,
} from '@/lib/driveCache';

const mockStore = new Map();
const mockTxOps = [];

jest.mock('idb', () => ({
  openDB: jest.fn(async () => ({
    transaction: jest.fn((storeName, mode) => {
      expect(storeName).toBe('files');
      expect(mode).toBe('readwrite');
      return {
        store: {
          clear: jest.fn(async () => {
            mockTxOps.push('clear');
            mockStore.clear();
          }),
          put: jest.fn(async (file) => {
            mockTxOps.push(`put:${file.id}`);
            mockStore.set(file.id, file);
          }),
        },
        get done() {
          mockTxOps.push('done');
          return Promise.resolve();
        },
      };
    }),
    getAll: jest.fn(async () => Array.from(mockStore.values())),
    clear: jest.fn(async () => {
      mockStore.clear();
    }),
  })),
}));

describe('driveCache', () => {
  beforeEach(() => {
    mockStore.clear();
    mockTxOps.length = 0;
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => {
    console.log.mockRestore();
  });

  it('replaces stale entries so deleted or renamed files do not return offline', async () => {
    await cacheDriveFiles([
      { id: 'f1', name: 'keep.txt' },
      { id: 'f2', name: 'deleted.txt' },
    ]);
    expect(await getCachedDriveFiles()).toEqual([
      { id: 'f1', name: 'keep.txt' },
      { id: 'f2', name: 'deleted.txt' },
    ]);

    mockTxOps.length = 0;
    await cacheDriveFiles([
      { id: 'f1', name: 'renamed.txt' },
      { id: 'f3', name: 'added.txt' },
    ]);

    expect(await getCachedDriveFiles()).toEqual([
      { id: 'f1', name: 'renamed.txt' },
      { id: 'f3', name: 'added.txt' },
    ]);
    expect(mockTxOps[0]).toBe('clear');
    expect(mockTxOps[mockTxOps.length - 1]).toBe('done');
    expect(openDB).toHaveBeenCalledTimes(1);
  });

  it('clears the cache when the latest listing is empty', async () => {
    await cacheDriveFiles([{ id: 'f1', name: 'only.txt' }]);
    await cacheDriveFiles([]);

    expect(await getCachedDriveFiles()).toEqual([]);
  });

  it('ignores non-array inputs without wiping existing cached files', async () => {
    await cacheDriveFiles([{ id: 'f1', name: 'keep.txt' }]);
    await cacheDriveFiles(null);

    expect(await getCachedDriveFiles()).toEqual([
      { id: 'f1', name: 'keep.txt' },
    ]);
  });

  it('clears cached files via clearDriveCache', async () => {
    await cacheDriveFiles([{ id: 'f1', name: 'only.txt' }]);
    await clearDriveCache();

    expect(await getCachedDriveFiles()).toEqual([]);
  });
});

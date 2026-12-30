import {
  DEFAULT_STORAGE_BYTES,
  MAX_STORAGE_BYTES,
  MAX_UPLOAD_BYTES,
  formatBytes,
  formatMegabytes,
  isBinaryUploadType,
  maxStorageBytesFor,
  maxUploadBytesFor,
  storedBytes,
} from '@/lib/uploadLimits';

const MB = 1024 * 1024;

describe('maxUploadBytesFor (#128)', () => {
  it("uses the user's own permissions.maxFileSize", () => {
    expect(maxUploadBytesFor({ permissions: { maxFileSize: 2 * MB } })).toBe(
      2 * MB,
    );
  });

  it('never goes above the global 50 MB cap', () => {
    expect(maxUploadBytesFor({ permissions: { maxFileSize: 500 * MB } })).toBe(
      MAX_UPLOAD_BYTES,
    );
  });

  it('blocks every upload when maxFileSize is 0', () => {
    expect(maxUploadBytesFor({ permissions: { maxFileSize: 0 } })).toBe(0);
  });

  it('falls back to the cap when the value is missing or broken', () => {
    for (const user of [
      null,
      undefined,
      {},
      { permissions: {} },
      { permissions: { maxFileSize: null } },
      { permissions: { maxFileSize: '' } },
      { permissions: { maxFileSize: '0' } },
      { permissions: { maxFileSize: true } },
      { permissions: { maxFileSize: false } },
      { permissions: { maxFileSize: 0.5 } },
      { permissions: { maxFileSize: -5 } },
      { permissions: { maxFileSize: NaN } },
      { permissions: { maxFileSize: 'lots' } },
      { permissions: { maxFileSize: Infinity } },
    ]) {
      expect(maxUploadBytesFor(user)).toBe(MAX_UPLOAD_BYTES);
    }
    expect(maxUploadBytesFor({ permissions: { maxFileSize: 100.9 } })).toBe(
      100,
    );
    expect(
      Object.is(maxUploadBytesFor({ permissions: { maxFileSize: -0 } }), 0),
    ).toBe(true);
  });
});

describe('isBinaryUploadType', () => {
  it('accepts audio and images only', () => {
    expect(isBinaryUploadType('audio/mpeg')).toBe(true);
    expect(isBinaryUploadType('image/png')).toBe(true);
    expect(isBinaryUploadType('text/plain')).toBe(false);
    expect(isBinaryUploadType('application/pdf')).toBe(false);
    expect(isBinaryUploadType('')).toBe(false);
    expect(isBinaryUploadType(undefined)).toBe(false);
  });
});

describe('formatMegabytes', () => {
  it('writes whole and fractional sizes', () => {
    expect(formatMegabytes(50 * MB)).toBe('50 MB');
    expect(formatMegabytes(1.5 * MB)).toBe('1.5 MB');
  });
});

describe('storedBytes', () => {
  it('counts the decoded bytes of a base64 data URL', () => {
    for (const length of [1, 2, 3, 10, 1000]) {
      const bytes = Buffer.alloc(length, 7);
      expect(
        storedBytes(`data:audio/mpeg;base64,${bytes.toString('base64')}`),
      ).toBe(length);
    }
  });

  it('counts UTF-8 bytes for plain text', () => {
    expect(storedBytes('abc')).toBe(3);
    expect(storedBytes('é')).toBe(2);
    expect(storedBytes(null)).toBe(0);
    expect(storedBytes(undefined)).toBe(0);
  });

  it('matches Buffer.from base64 length and never returns negative bytes', () => {
    for (const payload of [
      '',
      '=',
      '==',
      'A===',
      'AA==',
      'AAA=',
      'AAAA',
      'not!!valid',
      'QU JD\n',
    ]) {
      expect(storedBytes(`data:text/plain;base64,${payload}`)).toBe(
        Buffer.from(payload, 'base64').length,
      );
      expect(
        storedBytes(`data:text/plain;base64,${payload}`),
      ).toBeGreaterThanOrEqual(0);
    }
    // Empty MIME type is not treated as a base64 data URL (matches GET /api/files/[id]).
    const emptyMime = 'data:;base64,AAAA';
    expect(storedBytes(emptyMime)).toBe(Buffer.byteLength(emptyMime, 'utf8'));
  });
});

describe('maxStorageBytesFor (#316)', () => {
  it("uses the user's own permissions.maxStorageBytes", () => {
    expect(
      maxStorageBytesFor({ permissions: { maxStorageBytes: 25 * MB } }),
    ).toBe(25 * MB);
    expect(
      maxStorageBytesFor({ permissions: { maxStorageBytes: 100.9 } }),
    ).toBe(100);
  });

  it('never goes above MAX_STORAGE_BYTES', () => {
    expect(
      maxStorageBytesFor({
        permissions: { maxStorageBytes: MAX_STORAGE_BYTES * 4 },
      }),
    ).toBe(MAX_STORAGE_BYTES);
  });

  it('turns storing files off when maxStorageBytes is 0 or -0', () => {
    expect(maxStorageBytesFor({ permissions: { maxStorageBytes: 0 } })).toBe(0);
    expect(
      Object.is(
        maxStorageBytesFor({ permissions: { maxStorageBytes: -0 } }),
        0,
      ),
    ).toBe(true);
  });

  it('falls back to DEFAULT_STORAGE_BYTES when missing or broken', () => {
    for (const user of [
      null,
      undefined,
      {},
      { permissions: {} },
      { permissions: { maxStorageBytes: null } },
      { permissions: { maxStorageBytes: '' } },
      { permissions: { maxStorageBytes: '0' } },
      { permissions: { maxStorageBytes: true } },
      { permissions: { maxStorageBytes: false } },
      { permissions: { maxStorageBytes: 0.5 } },
      { permissions: { maxStorageBytes: -100 } },
      { permissions: { maxStorageBytes: NaN } },
      { permissions: { maxStorageBytes: 'unlimited' } },
      { permissions: { maxStorageBytes: Infinity } },
    ]) {
      expect(maxStorageBytesFor(user)).toBe(DEFAULT_STORAGE_BYTES);
    }
  });
});

describe('formatBytes', () => {
  it('formats B, KB, MB, and GB cleanly without rounding remaining space up', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(-5)).toBe('0 B');
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(1024)).toBe('1 KB');
    expect(formatBytes(1536)).toBe('1.5 KB');
    expect(formatBytes(MB - 1)).toBe('1023.9 KB');
    expect(formatBytes(MB)).toBe('1 MB');
    expect(formatBytes(1.5 * MB)).toBe('1.5 MB');
    expect(formatBytes(1024 * MB)).toBe('1 GB');
    expect(formatBytes(1.5 * 1024 * MB)).toBe('1.5 GB');
  });
});

import {
  MAX_UPLOAD_BYTES,
  formatMegabytes,
  isBinaryUploadType,
  maxUploadBytesFor,
} from '@/lib/uploadLimits';
import { storedBytes } from '@/pages/api/files/index';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/models/File', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({ verifyToken: jest.fn() }));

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

  it('falls back to the cap when the value is missing or broken', () => {
    for (const user of [
      null,
      undefined,
      {},
      { permissions: {} },
      { permissions: { maxFileSize: 0 } },
      { permissions: { maxFileSize: -5 } },
      { permissions: { maxFileSize: 'lots' } },
      { permissions: { maxFileSize: Infinity } },
    ]) {
      expect(maxUploadBytesFor(user)).toBe(MAX_UPLOAD_BYTES);
    }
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
  });
});

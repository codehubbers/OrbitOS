import mongoose from 'mongoose';
import healthHandler from '@/pages/api/health';
import dbConnect from '@/lib/mongodb';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('mongoose', () => ({
  __esModule: true,
  default: {
    connection: {
      readyState: 1,
      db: {
        admin: jest.fn(() => ({
          ping: jest.fn().mockResolvedValue({ ok: 1 }),
        })),
      },
    },
  },
}));

function createRes() {
  const res = {
    statusCode: 200,
    body: undefined,
    headers: {},
    setHeader: jest.fn((name, value) => {
      res.headers[name.toLowerCase()] = value;
    }),
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body) => {
      res.body = body;
      return res;
    }),
  };
  return res;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'error').mockImplementation(() => {});
  dbConnect.mockResolvedValue(undefined);
  mongoose.connection.readyState = 1;
  mongoose.connection.db = {
    admin: jest.fn(() => ({ ping: jest.fn().mockResolvedValue({ ok: 1 }) })),
  };
});

afterEach(() => {
  console.error.mockRestore();
});

describe('GET /api/health', () => {
  it('returns 200 when MongoDB is connected and responds to ping', async () => {
    const res = createRes();
    await healthHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({
      status: 'OK',
      message: 'OrbitOS API is running',
      database: 'connected',
    });
  });

  it('returns 503 when dbConnect fails without leaking details', async () => {
    dbConnect.mockRejectedValueOnce(new Error('mongodb://secret:pass@host'));
    const res = createRes();
    await healthHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ status: 'ERROR', database: 'disconnected' });
  });

  it('returns 503 when mongoose readyState is not connected', async () => {
    mongoose.connection.readyState = 0;
    const res = createRes();
    await healthHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ status: 'ERROR', database: 'disconnected' });
  });

  it('returns 503 when MongoDB ping fails', async () => {
    mongoose.connection.db = {
      admin: jest.fn(() => ({
        ping: jest.fn().mockRejectedValue(new Error('ping timeout')),
      })),
    };
    const res = createRes();
    await healthHandler({ method: 'GET' }, res);
    expect(res.statusCode).toBe(503);
    expect(res.body).toEqual({ status: 'ERROR', database: 'disconnected' });
  });

  it('returns 405 for non-GET methods with Allow header', async () => {
    const res = createRes();
    await healthHandler({ method: 'POST' }, res);
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET');
  });
});

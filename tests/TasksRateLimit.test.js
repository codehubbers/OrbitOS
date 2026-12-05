/**
 * @fileoverview The /api/tasks routes share one write rate limit (#92).
 * Reads are never limited; writes past the limit answer 429 on every
 * tasks route, because they count against the same bucket.
 */
import listHandler from '@/pages/api/tasks/index';
import orderHandler from '@/pages/api/tasks/order';
import listsHandler from '@/pages/api/tasks/lists/index';
import dbConnect from '@/lib/mongodb';
import { verifyToken } from '@/lib/auth';
import { TASKS_WRITE_LIMIT } from '@/lib/tasksApi';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({ verifyToken: jest.fn() }));
jest.mock('@/models/Task', () => ({
  __esModule: true,
  default: require('./helpers/memoryModel').createMemoryModel({
    idPrefix: '1',
    defaults: { listId: null, order: 0 },
  }),
}));
jest.mock('@/models/TaskList', () => ({
  __esModule: true,
  default: require('./helpers/memoryModel').createMemoryModel({
    idPrefix: '2',
  }),
}));

async function call(handler, method, body) {
  const res = {
    statusCode: 200,
    headers: {},
    status(code) {
      res.statusCode = code;
      return res;
    },
    json() {
      return res;
    },
    setHeader(name, value) {
      res.headers[name.toLowerCase()] = value;
    },
  };
  const req = {
    method,
    query: {},
    body,
    headers: {},
    cookies: {},
    socket: { remoteAddress: '203.0.113.7' },
  };
  await handler(req, res);
  return res;
}

beforeEach(() => {
  dbConnect.mockResolvedValue({});
  verifyToken.mockResolvedValue({ _id: 'aaaaaaaaaaaaaaaaaaaaaaaa' });
});

it('answers 429 to writes past the limit, on every tasks route', async () => {
  // Invalid reorders still count: the limit is on requests, not successes.
  for (let i = 0; i < TASKS_WRITE_LIMIT.max; i += 1) {
    const res = await call(orderHandler, 'PUT', {});
    expect(res.statusCode).toBe(400);
  }

  const createTask = await call(listHandler, 'POST', { title: 'Late' });
  const createList = await call(listsHandler, 'POST', { name: 'Late' });
  const read = await call(listHandler, 'GET');

  expect(createTask.statusCode).toBe(429);
  expect(createList.statusCode).toBe(429);
  expect(read.statusCode).toBe(200);
});

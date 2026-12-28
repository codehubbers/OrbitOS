/**
 * @fileoverview /api/events routes (#87).
 *
 * The Event model is replaced by a small in-memory store that honours the
 * filters the routes pass, so these tests prove that a user only ever
 * reaches their own events (another user's event answers 404).
 */
import listHandler from '@/pages/api/events/index';
import itemHandler from '@/pages/api/events/[id]';
import dbConnect from '@/lib/mongodb';
import { verifyToken } from '@/lib/auth';
import { AuthError } from '@/lib/authErrors';
import Event from '@/models/Event';
import { EVENTS_MAX_PER_USER, parseEventInput } from '@/lib/calendarEvents';
import { EVENTS_WRITE_LIMIT } from '@/lib/eventsApi';

jest.mock('@/lib/mongodb', () => ({ __esModule: true, default: jest.fn() }));
jest.mock('@/lib/auth', () => ({ verifyToken: jest.fn() }));

jest.mock('@/models/Event', () => {
  const store = [];
  let nextId = 1;
  const matches = (doc, filter) =>
    Object.entries(filter).every(([key, cond]) => {
      const value = doc[key];
      if (cond && typeof cond === 'object' && !(cond instanceof Date)) {
        if (cond.$lte !== undefined && !(value <= cond.$lte)) return false;
        if (cond.$gte !== undefined && !(value >= cond.$gte)) return false;
        return true;
      }
      return String(value) === String(cond);
    });
  const plain = (doc) => {
    if (!doc) return null;
    const { save, ...rest } = doc;
    return { ...rest };
  };
  const withSave = (doc) => {
    doc.save = jest.fn(async () => doc);
    return doc;
  };
  const query = (result) => {
    const promise = Promise.resolve(result);
    promise.lean = () =>
      Promise.resolve(
        Array.isArray(result) ? result.map(plain) : plain(result),
      );
    promise.sort = () => promise;
    promise.limit = () => promise;
    return promise;
  };

  const Event = {
    __store: store,
    __reset() {
      store.length = 0;
      nextId = 1;
    },
    __insert(fields) {
      const _id = String(nextId++).padStart(24, '0');
      const doc = withSave({
        _id,
        allDay: false,
        color: 'blue',
        reminder: null,
        ...fields,
      });
      store.push(doc);
      return doc;
    },
    create: jest.fn(async (fields) => plain(Event.__insert(fields))),
    countDocuments: jest.fn(
      async (filter) => store.filter((doc) => matches(doc, filter)).length,
    ),
    find: jest.fn((filter) =>
      query(
        store
          .filter((doc) => matches(doc, filter))
          .sort((a, b) => a.start - b.start),
      ),
    ),
    findOne: jest.fn((filter) =>
      query(store.find((doc) => matches(doc, filter)) || null),
    ),
    findOneAndDelete: jest.fn(async (filter) => {
      const index = store.findIndex((doc) => matches(doc, filter));
      if (index === -1) return null;
      return plain(store.splice(index, 1)[0]);
    }),
  };
  return { __esModule: true, default: Event };
});

const ALICE = { _id: 'aaaaaaaaaaaaaaaaaaaaaaaa', username: 'alice' };
const BOB = { _id: 'bbbbbbbbbbbbbbbbbbbbbbbb', username: 'bob' };

function createResponse() {
  const res = {
    statusCode: 200,
    body: undefined,
    headers: {},
    status: jest.fn((code) => {
      res.statusCode = code;
      return res;
    }),
    json: jest.fn((body) => {
      res.body = body;
      return res;
    }),
    setHeader: jest.fn((name, value) => {
      res.headers[name.toLowerCase()] = value;
    }),
  };
  return res;
}

async function call(handler, { method = 'GET', query = {}, body } = {}) {
  const res = createResponse();
  await handler({ method, query, body, headers: {}, cookies: {} }, res);
  return res;
}

const signIn = (user) => verifyToken.mockResolvedValue(user);

const validBody = {
  title: '  Standup  ',
  start: '2026-12-07T09:00:00.000Z',
  end: '2026-12-07T09:15:00.000Z',
  allDay: false,
  color: 'green',
  reminder: 10,
};

beforeEach(() => {
  jest.clearAllMocks();
  Event.__reset();
  dbConnect.mockResolvedValue(undefined);
  signIn(ALICE);
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe('authentication', () => {
  beforeEach(() => {
    verifyToken.mockRejectedValue(new AuthError('No token provided'));
  });

  it.each([
    ['GET', listHandler, {}],
    ['POST', listHandler, {}],
    ['GET', itemHandler, { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }],
    ['PUT', itemHandler, { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }],
    ['DELETE', itemHandler, { id: 'aaaaaaaaaaaaaaaaaaaaaaaa' }],
  ])('%s answers 401 without a session', async (method, handler, query) => {
    const res = await call(handler, { method, query, body: validBody });
    expect(res.statusCode).toBe(401);
    expect(res.body).toEqual({ error: 'Not signed in' });
    expect(Event.create).not.toHaveBeenCalled();
    expect(Event.find).not.toHaveBeenCalled();
    expect(Event.findOne).not.toHaveBeenCalled();
  });

  it('answers 503 when the database is down', async () => {
    dbConnect.mockRejectedValue(new Error('ECONNREFUSED'));
    const res = await call(listHandler);
    expect(res.statusCode).toBe(503);
  });

  it('answers 405 for other methods', async () => {
    const res = await call(listHandler, { method: 'PATCH' });
    expect(res.statusCode).toBe(405);
    expect(res.headers.allow).toBe('GET, POST');
  });
});

describe('POST /api/events', () => {
  it('creates an event for the signed-in user', async () => {
    const res = await call(listHandler, { method: 'POST', body: validBody });

    expect(res.statusCode).toBe(201);
    expect(res.body.event).toMatchObject({
      userId: ALICE._id,
      title: 'Standup',
      color: 'green',
      reminder: 10,
      allDay: false,
    });
    // Stored as UTC Date values.
    expect(res.body.event.start).toEqual(new Date(validBody.start));
    expect(res.body.event.end).toEqual(new Date(validBody.end));
  });

  it('ignores userId, _id and unknown fields in the body', async () => {
    const res = await call(listHandler, {
      method: 'POST',
      body: { ...validBody, userId: BOB._id, _id: 'x', isAdmin: true },
    });

    expect(res.statusCode).toBe(201);
    const created = Event.create.mock.calls[0][0];
    expect(created.userId).toBe(ALICE._id);
    expect(created).not.toHaveProperty('_id');
    expect(created).not.toHaveProperty('isAdmin');
  });

  it.each([
    ['a missing title', { title: '   ' }, 'title'],
    ['a title that is too long', { title: 'x'.repeat(201) }, 'title'],
    ['a non-string title', { title: { $ne: '' } }, 'title'],
    ['an invalid start', { start: 'not a date' }, 'start'],
    ['an end before the start', { end: '2026-12-07T08:00:00.000Z' }, 'end'],
    ['an unknown colour', { color: 'chartreuse' }, 'color'],
    ['a negative reminder', { reminder: -5 }, 'reminder'],
    ['a fractional reminder', { reminder: 2.5 }, 'reminder'],
    ['a non-boolean allDay', { allDay: 'yes' }, 'allDay'],
  ])('rejects %s with 400', async (_name, patch, field) => {
    const res = await call(listHandler, {
      method: 'POST',
      body: { ...validBody, ...patch },
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('Invalid request');
    expect(res.body.details.map((d) => d.field)).toContain(field);
    expect(Event.create).not.toHaveBeenCalled();
  });

  it('rejects creating an event when the user is at the limit with 409', async () => {
    Event.countDocuments.mockResolvedValueOnce(EVENTS_MAX_PER_USER);
    const res = await call(listHandler, { method: 'POST', body: validBody });

    expect(res.statusCode).toBe(409);
    expect(res.body).toEqual({
      error: `You can keep at most ${EVENTS_MAX_PER_USER} events`,
    });
    expect(Event.create).not.toHaveBeenCalled();
  });

  it('sets rate-limit headers on write requests', async () => {
    const res = await call(listHandler, { method: 'POST', body: validBody });

    expect(res.statusCode).toBe(201);
    expect(res.headers['ratelimit-limit']).toBe(String(EVENTS_WRITE_LIMIT.max));
    expect(res.headers['ratelimit-remaining']).toBeDefined();
  });
});

describe('GET /api/events', () => {
  beforeEach(() => {
    Event.__insert({
      userId: ALICE._id,
      title: 'Alice early',
      start: new Date('2026-12-01T10:00:00Z'),
      end: new Date('2026-12-01T11:00:00Z'),
    });
    Event.__insert({
      userId: ALICE._id,
      title: 'Alice later',
      start: new Date('2026-12-20T10:00:00Z'),
      end: new Date('2026-12-20T11:00:00Z'),
    });
    Event.__insert({
      userId: BOB._id,
      title: 'Bob private',
      start: new Date('2026-12-01T10:00:00Z'),
      end: new Date('2026-12-01T11:00:00Z'),
    });
  });

  it("lists only the signed-in user's events", async () => {
    const res = await call(listHandler);

    expect(res.statusCode).toBe(200);
    expect(res.body.events.map((e) => e.title)).toEqual([
      'Alice early',
      'Alice later',
    ]);
  });

  it('filters by an overlapping from/to range', async () => {
    const res = await call(listHandler, {
      query: { from: '2026-12-15T00:00:00Z', to: '2026-12-31T00:00:00Z' },
    });

    expect(res.body.events.map((e) => e.title)).toEqual(['Alice later']);
    expect(Event.find).toHaveBeenCalledWith({
      userId: ALICE._id,
      start: { $lte: new Date('2026-12-31T00:00:00Z') },
      end: { $gte: new Date('2026-12-15T00:00:00Z') },
    });
  });

  it.each([
    [{ from: 'yesterday-ish' }, 'from'],
    [{ to: ['2026-01-01'] }, 'to'],
    [{ from: '2026-12-31', to: '2026-12-01' }, 'to'],
  ])('rejects an invalid range %j', async (query, field) => {
    const res = await call(listHandler, { query });
    expect(res.statusCode).toBe(400);
    expect(res.body.details[0].field).toBe(field);
  });
});

describe('/api/events/:id', () => {
  let aliceEvent;
  let bobEvent;

  beforeEach(() => {
    aliceEvent = Event.__insert({
      userId: ALICE._id,
      title: 'Dentist',
      start: new Date('2026-12-03T14:00:00Z'),
      end: new Date('2026-12-03T15:00:00Z'),
    });
    bobEvent = Event.__insert({
      userId: BOB._id,
      title: 'Bob secret',
      start: new Date('2026-12-03T14:00:00Z'),
      end: new Date('2026-12-03T15:00:00Z'),
    });
  });

  it('returns an own event', async () => {
    const res = await call(itemHandler, { query: { id: aliceEvent._id } });
    expect(res.statusCode).toBe(200);
    expect(res.body.event.title).toBe('Dentist');
    expect(Event.findOne).toHaveBeenCalledWith({
      _id: aliceEvent._id,
      userId: ALICE._id,
    });
  });

  it("answers 404 for another user's event", async () => {
    const res = await call(itemHandler, { query: { id: bobEvent._id } });
    expect(res.statusCode).toBe(404);
    expect(res.body).toEqual({ error: 'Event not found' });
  });

  it.each([['not-an-id'], [['aaaaaaaaaaaaaaaaaaaaaaaa']], [undefined]])(
    'answers 404 for a malformed id %j without querying',
    async (id) => {
      const res = await call(itemHandler, { query: { id } });
      expect(res.statusCode).toBe(404);
      expect(Event.findOne).not.toHaveBeenCalled();
    },
  );

  it('updates whitelisted fields of an own event', async () => {
    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: aliceEvent._id },
      body: {
        title: ' Dentist (moved) ',
        color: 'red',
        reminder: null,
        userId: BOB._id,
      },
    });

    expect(res.statusCode).toBe(200);
    expect(aliceEvent).toMatchObject({
      title: 'Dentist (moved)',
      color: 'red',
      reminder: null,
      userId: ALICE._id,
    });
    expect(aliceEvent.save).toHaveBeenCalled();
  });

  it('checks the end against the stored start on a partial update', async () => {
    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: aliceEvent._id },
      body: { end: '2026-12-03T13:00:00Z' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.details[0].field).toBe('end');
    expect(aliceEvent.save).not.toHaveBeenCalled();
  });

  it('rejects invalid update fields', async () => {
    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: aliceEvent._id },
      body: { title: '', color: 'neon' },
    });

    expect(res.statusCode).toBe(400);
    expect(res.body.details.map((d) => d.field).sort()).toEqual([
      'color',
      'title',
    ]);
  });

  it("cannot update another user's event", async () => {
    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: bobEvent._id },
      body: { title: 'Hijacked' },
    });

    expect(res.statusCode).toBe(404);
    expect(bobEvent.title).toBe('Bob secret');
    expect(bobEvent.save).not.toHaveBeenCalled();
  });

  it('deletes an own event', async () => {
    const res = await call(itemHandler, {
      method: 'DELETE',
      query: { id: aliceEvent._id },
    });

    expect(res.statusCode).toBe(200);
    expect(Event.__store).not.toContain(aliceEvent);
  });

  it("cannot delete another user's event", async () => {
    const res = await call(itemHandler, {
      method: 'DELETE',
      query: { id: bobEvent._id },
    });

    expect(res.statusCode).toBe(404);
    expect(Event.__store).toContain(bobEvent);
  });

  it('turns a mongoose ValidationError into 400', async () => {
    aliceEvent.save.mockRejectedValueOnce(
      Object.assign(new Error('invalid'), {
        name: 'ValidationError',
        errors: { title: { path: 'title', message: 'too long' } },
      }),
    );
    const res = await call(itemHandler, {
      method: 'PUT',
      query: { id: aliceEvent._id },
      body: { title: 'ok' },
    });
    expect(res.statusCode).toBe(400);
    expect(res.body.details).toEqual([{ field: 'title', message: 'too long' }]);
  });
});

describe('parseEventInput', () => {
  it('accepts a partial update without requiring other fields', () => {
    expect(parseEventInput({ color: 'teal' }, { partial: true })).toEqual({
      value: { color: 'teal' },
      errors: [],
    });
  });

  it('requires title, start and end on create', () => {
    const { errors } = parseEventInput({});
    expect(errors.map((e) => e.field)).toEqual(['title', 'start', 'end']);
  });
});

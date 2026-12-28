// /api/events (#87): list and create the signed-in user's calendar events.
//
// GET  ?from=<date>&to=<date>  events overlapping the range (both optional)
// POST { title, start, end, allDay?, color?, reminder? }
import Event from '../../../models/Event';
import {
  atEventLimit,
  getEventsUser,
  sendEventsError,
  sendInvalid,
  withEventsRateLimit,
} from '../../../lib/eventsApi';
import {
  EVENTS_LIST_LIMIT,
  EVENTS_MAX_PER_USER,
  parseEventInput,
} from '../../../lib/calendarEvents';

const parseQueryDate = (value) => {
  if (typeof value !== 'string' || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

async function listEvents(req, res, user) {
  const range = {};
  const details = [];
  for (const field of ['from', 'to']) {
    if (req.query[field] === undefined) continue;
    range[field] = parseQueryDate(req.query[field]);
    if (!range[field]) {
      details.push({ field, message: `${field} must be a date` });
    }
  }
  if (details.length) return sendInvalid(res, details);

  const { from, to } = range;
  if (from && to && to < from) {
    return sendInvalid(res, [
      { field: 'to', message: 'to must not be before from' },
    ]);
  }
  const query = { userId: user._id };
  // Overlap, not containment: an event that started before `from` but is
  // still running is part of the range.
  if (to) query.start = { $lte: to };
  if (from) query.end = { $gte: from };

  const events = await Event.find(query)
    .sort({ start: 1 })
    .limit(EVENTS_LIST_LIMIT)
    .lean();
  return res.status(200).json({ events });
}

async function createEvent(req, res, user) {
  const { value, errors } = parseEventInput(req.body);
  if (errors.length) return sendInvalid(res, errors);

  if (await atEventLimit(res, Event, user, EVENTS_MAX_PER_USER)) return;
  const event = await Event.create({ ...value, userId: user._id });
  return res.status(201).json({ event });
}

async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await getEventsUser(req, res);
  if (!user) return;

  try {
    if (req.method === 'GET') return await listEvents(req, res, user);
    return await createEvent(req, res, user);
  } catch (error) {
    return sendEventsError(res, error, 'Failed to process events');
  }
}

export default withEventsRateLimit(handler);

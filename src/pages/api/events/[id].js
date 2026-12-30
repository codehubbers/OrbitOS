// /api/events/:id (#87): read, update or delete one of the signed-in user's
// events. Every lookup filters on both _id and userId, so someone else's
// event answers 404 exactly like a missing one.
import Event from '../../../models/Event';
import {
  getEventsUser,
  sendEventsError,
  sendInvalid,
  withEventsRateLimit,
} from '../../../lib/eventsApi';
import { parseEventInput } from '../../../lib/calendarEvents';
import { OBJECT_ID } from '../../../middleware/withValidation';

const notFound = (res) => res.status(404).json({ error: 'Event not found' });

async function updateEvent(req, res, filter) {
  const { value, errors } = parseEventInput(req.body, { partial: true });
  if (errors.length) return sendInvalid(res, errors);

  const event = await Event.findOne(filter);
  if (!event) return notFound(res);

  // Check the order against the stored value when only one end changes.
  const start = value.start || event.start;
  const end = value.end || event.end;
  if (end < start) {
    return sendInvalid(res, [
      { field: 'end', message: 'end must not be before start' },
    ]);
  }

  Object.assign(event, value);
  await event.save();
  return res.status(200).json({ event });
}

async function handler(req, res) {
  if (!['GET', 'PUT', 'DELETE'].includes(req.method)) {
    res.setHeader('Allow', 'GET, PUT, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const user = await getEventsUser(req, res);
  if (!user) return;

  const { id } = req.query;
  // Only a plain ObjectId string reaches the query: never an object such
  // as {"$ne": null}, and malformed ids are simply "not found".
  if (typeof id !== 'string' || !OBJECT_ID.test(id)) return notFound(res);
  const filter = { _id: id, userId: user._id };

  try {
    if (req.method === 'GET') {
      const event = await Event.findOne(filter).lean();
      return event ? res.status(200).json({ event }) : notFound(res);
    }
    if (req.method === 'PUT') return await updateEvent(req, res, filter);

    const deleted = await Event.findOneAndDelete(filter);
    return deleted
      ? res.status(200).json({ message: 'Event deleted', id })
      : notFound(res);
  } catch (error) {
    return sendEventsError(res, error, 'Failed to process event');
  }
}

export default withEventsRateLimit(handler);

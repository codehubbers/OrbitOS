// Shared rules for calendar events (#87), used by the Event model, the
// /api/events routes and the Calendar app so all three agree on what a
// valid event is. No mongoose import here: the client bundles this file.

export const TITLE_MAX_LENGTH = 200;
// One week: longer reminders are almost always a typo.
export const REMINDER_MAX_MINUTES = 7 * 24 * 60;
// A single GET never returns more than this many events.
export const EVENTS_LIST_LIMIT = 1000;
// Soft per-user storage cap for POST /api/events (kept separate from the
// GET page size so changing one never silently changes the other).
export const EVENTS_MAX_PER_USER = 1000;

// Colour categories. Stored as the key; the UI maps each to a swatch.
export const EVENT_COLORS = [
  'blue',
  'green',
  'red',
  'orange',
  'purple',
  'teal',
  'gray',
];
export const DEFAULT_EVENT_COLOR = 'blue';

const toDate = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Validates and normalises an event payload.
 *
 * @param {object} body - the request body.
 * @param {object} [options]
 * @param {boolean} [options.partial] - PUT: only the given fields are checked.
 * @returns {{ value: object, errors: {field: string, message: string}[] }}
 *   `value` holds only whitelisted, cleaned fields (title, start, end,
 *   allDay, color, reminder); userId and _id never come from the body.
 */
export function parseEventInput(body, { partial = false } = {}) {
  const errors = [];
  const value = {};
  const input = body && typeof body === 'object' ? body : {};
  const has = (field) => input[field] !== undefined;

  if (has('title') || !partial) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (!title) {
      errors.push({ field: 'title', message: 'Title is required' });
    } else if (title.length > TITLE_MAX_LENGTH) {
      errors.push({
        field: 'title',
        message: `Title must be at most ${TITLE_MAX_LENGTH} characters`,
      });
    } else {
      value.title = title;
    }
  }

  for (const field of ['start', 'end']) {
    if (!has(field) && partial) continue;
    const date = toDate(input[field]);
    if (!date) {
      errors.push({ field, message: `${field} must be a valid date` });
    } else {
      value[field] = date;
    }
  }

  if (has('allDay')) {
    if (typeof input.allDay !== 'boolean') {
      errors.push({ field: 'allDay', message: 'allDay must be a boolean' });
    } else {
      value.allDay = input.allDay;
    }
  }

  if (has('color')) {
    if (!EVENT_COLORS.includes(input.color)) {
      errors.push({
        field: 'color',
        message: `color must be one of ${EVENT_COLORS.join(', ')}`,
      });
    } else {
      value.color = input.color;
    }
  }

  if (has('reminder')) {
    const { reminder } = input;
    if (reminder === null) {
      value.reminder = null;
    } else if (
      !Number.isInteger(reminder) ||
      reminder < 0 ||
      reminder > REMINDER_MAX_MINUTES
    ) {
      errors.push({
        field: 'reminder',
        message: `reminder must be null or whole minutes from 0 to ${REMINDER_MAX_MINUTES}`,
      });
    } else {
      value.reminder = reminder;
    }
  }

  if (value.start && value.end && value.end < value.start) {
    errors.push({ field: 'end', message: 'end must not be before start' });
  }

  return { value, errors };
}

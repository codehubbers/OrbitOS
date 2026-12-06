// Shared rules for To-Do tasks and lists (#92), used by the Task and
// TaskList models, the /api/tasks routes and the To-Do app so all of them
// agree on what a valid task is. No mongoose import here: the client
// bundles this file.

export const TITLE_MAX_LENGTH = 200;
export const NOTES_MAX_LENGTH = 5000;
export const LIST_NAME_MAX_LENGTH = 100;
// 0 none, 1 low, 2 medium, 3 high.
export const PRIORITY_MAX = 3;
// One week, as for calendar reminders: longer is almost always a typo.
export const REMINDER_MAX_MINUTES = 7 * 24 * 60;
// Per-user caps. They are also the GET limits, so a GET never truncates and
// every list stays small enough to reorder in one request.
export const TASKS_LIST_LIMIT = 1000;
export const LISTS_LIMIT = 200;

// Same rule as OBJECT_ID in middleware/withValidation, kept here so the
// client bundle does not pull in express-validator.
const OBJECT_ID = /^[a-f0-9]{24}$/i;

const isObjectId = (value) =>
  typeof value === 'string' && OBJECT_ID.test(value);

const asObject = (body) => (body && typeof body === 'object' ? body : {});

const ok = (value) => ({ value });
const fail = (message) => ({ message });

const toDate = (value) => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const isWholeNumberIn = (value, min, max) =>
  Number.isInteger(value) && value >= min && value <= max;

const booleanRule = (field) => (value) =>
  typeof value === 'boolean' ? ok(value) : fail(`${field} must be a boolean`);

// Optional task fields: each rule returns { value } or { message }.
const TASK_RULES = {
  notes: (value) =>
    typeof value === 'string' && value.length <= NOTES_MAX_LENGTH
      ? ok(value)
      : fail(`notes must be text of at most ${NOTES_MAX_LENGTH} characters`),
  done: booleanRule('done'),
  allDay: booleanRule('allDay'),
  dueDate: (value) => {
    if (value === null) return ok(null);
    const date = toDate(value);
    return date ? ok(date) : fail('dueDate must be null or a valid date');
  },
  reminder: (value) =>
    value === null || isWholeNumberIn(value, 0, REMINDER_MAX_MINUTES)
      ? ok(value)
      : fail(
          `reminder must be null or whole minutes from 0 to ${REMINDER_MAX_MINUTES}`,
        ),
  priority: (value) =>
    isWholeNumberIn(value, 0, PRIORITY_MAX)
      ? ok(value)
      : fail(`priority must be a whole number from 0 to ${PRIORITY_MAX}`),
  listId: (value) => {
    if (value === null) return ok(null);
    return isObjectId(value)
      ? ok(value.toLowerCase())
      : fail('listId must be null (Inbox) or a list id');
  },
};

/** Checks a required, trimmed text field such as a title or a name. */
function requiredText(input, field, label, maxLength) {
  const text = typeof input[field] === 'string' ? input[field].trim() : '';
  if (!text) return fail(`${label} is required`);
  if (text.length > maxLength) {
    return fail(`${label} must be at most ${maxLength} characters`);
  }
  return ok(text);
}

/** Collects rule results into { value, errors }. */
function collect(results) {
  const value = {};
  const errors = [];
  for (const [field, result] of results) {
    if ('message' in result) errors.push({ field, message: result.message });
    else value[field] = result.value;
  }
  return { value, errors };
}

/**
 * Validates and normalises a task payload.
 *
 * @param {object} body - the request body.
 * @param {object} [options]
 * @param {boolean} [options.partial] - PUT: only the given fields are checked.
 * @returns {{ value: object, errors: {field: string, message: string}[] }}
 *   `value` holds only whitelisted, cleaned fields. userId, _id and order
 *   never come from the body (order changes through PUT /api/tasks/order).
 */
export function parseTaskInput(body, { partial = false } = {}) {
  const input = asObject(body);
  const results = [];
  if (input.title !== undefined || !partial) {
    results.push([
      'title',
      requiredText(input, 'title', 'Title', TITLE_MAX_LENGTH),
    ]);
  }
  for (const [field, rule] of Object.entries(TASK_RULES)) {
    if (input[field] !== undefined) results.push([field, rule(input[field])]);
  }
  return collect(results);
}

/** Validates a list payload: { name }. */
export function parseListInput(body) {
  const input = asObject(body);
  return collect([
    ['name', requiredText(input, 'name', 'Name', LIST_NAME_MAX_LENGTH)],
  ]);
}

function orderIds(ids) {
  if (!Array.isArray(ids) || ids.length > TASKS_LIST_LIMIT) {
    return fail(`ids must be an array of at most ${TASKS_LIST_LIMIT} ids`);
  }
  if (!ids.every(isObjectId)) return fail('ids must all be task ids');
  const normalised = ids.map((id) => id.toLowerCase());
  return new Set(normalised).size === normalised.length
    ? ok(normalised)
    : fail('ids must not repeat');
}

/**
 * Validates a reorder payload: { listId: null | id, ids: [id, ...] }, the
 * tasks of one list (null is the Inbox) in their new order.
 */
export function parseOrderInput(body) {
  const input = asObject(body);
  return collect([
    [
      'listId',
      input.listId === undefined
        ? fail('listId must be null (Inbox) or a list id')
        : TASK_RULES.listId(input.listId),
    ],
    ['ids', orderIds(input.ids)],
  ]);
}

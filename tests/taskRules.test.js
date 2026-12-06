// Shared To-Do rules (#92): the API and the app both validate with these.
import {
  NOTES_MAX_LENGTH,
  PRIORITY_MAX,
  REMINDER_MAX_MINUTES,
  TASKS_LIST_LIMIT,
  parseListInput,
  parseOrderInput,
  parseTaskInput,
} from '@/lib/tasks';

const ID_A = 'aaaaaaaaaaaaaaaaaaaaaaaa';
const ID_B = 'bbbbbbbbbbbbbbbbbbbbbbbb';
const fields = ({ errors }) => errors.map((e) => e.field).sort();

describe('parseTaskInput', () => {
  it('requires a title on create', () => {
    expect(fields(parseTaskInput({}))).toEqual(['title']);
    expect(fields(parseTaskInput(null))).toEqual(['title']);
  });

  it('accepts a partial update without requiring the title', () => {
    const { value, errors } = parseTaskInput({ done: true }, { partial: true });

    expect(errors).toEqual([]);
    expect(value).toEqual({ done: true });
  });

  it('keeps only whitelisted, cleaned fields', () => {
    const { value, errors } = parseTaskInput({
      title: '  Call mum ',
      notes: 'after 6pm',
      dueDate: '2026-12-24T18:00:00.000Z',
      allDay: false,
      reminder: 30,
      priority: PRIORITY_MAX,
      listId: ID_A.toUpperCase(),
      userId: ID_B,
      order: 3,
    });

    expect(errors).toEqual([]);
    expect(value).toEqual({
      title: 'Call mum',
      notes: 'after 6pm',
      dueDate: new Date('2026-12-24T18:00:00.000Z'),
      allDay: false,
      reminder: 30,
      priority: PRIORITY_MAX,
      listId: ID_A,
    });
  });

  it('accepts null to clear the due date, reminder and list', () => {
    const { value, errors } = parseTaskInput(
      { dueDate: null, reminder: null, listId: null },
      { partial: true },
    );

    expect(errors).toEqual([]);
    expect(value).toEqual({ dueDate: null, reminder: null, listId: null });
  });

  it.each([
    ['notes', { notes: 'x'.repeat(NOTES_MAX_LENGTH + 1) }],
    ['notes', { notes: 42 }],
    ['done', { done: 'true' }],
    ['allDay', { allDay: 1 }],
    ['dueDate', { dueDate: 'tomorrow-ish' }],
    ['dueDate', { dueDate: {} }],
    ['reminder', { reminder: REMINDER_MAX_MINUTES + 1 }],
    ['reminder', { reminder: '10' }],
    ['priority', { priority: -1 }],
    ['priority', { priority: '2' }],
    ['listId', { listId: 'inbox' }],
    ['listId', { listId: { $ne: null } }],
  ])('rejects an invalid %s', (field, input) => {
    expect(fields(parseTaskInput(input, { partial: true }))).toEqual([field]);
  });
});

describe('parseListInput', () => {
  it('trims the name', () => {
    expect(parseListInput({ name: ' Work ' })).toEqual({
      value: { name: 'Work' },
      errors: [],
    });
  });

  it('requires a name', () => {
    expect(fields(parseListInput({ name: 7 }))).toEqual(['name']);
  });
});

describe('parseOrderInput', () => {
  it('accepts the Inbox (null) or a list id, and lower-cases ids', () => {
    expect(
      parseOrderInput({ listId: null, ids: [ID_A.toUpperCase(), ID_B] }),
    ).toEqual({ value: { listId: null, ids: [ID_A, ID_B] }, errors: [] });
    expect(parseOrderInput({ listId: ID_A, ids: [] }).errors).toEqual([]);
  });

  it.each([
    ['listId', { ids: [ID_A] }],
    ['listId', { listId: 'inbox', ids: [ID_A] }],
    ['ids', { listId: null, ids: 'all' }],
    ['ids', { listId: null, ids: [ID_A, ID_A] }],
    ['ids', { listId: null, ids: [ID_A, { $gt: '' }] }],
    [
      'ids',
      { listId: null, ids: Array.from({ length: TASKS_LIST_LIMIT + 1 }) },
    ],
  ])('rejects an invalid %s', (field, input) => {
    expect(fields(parseOrderInput(input))).toEqual([field]);
  });
});

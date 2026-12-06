/**
 * @jest-environment node
 */
// Event schema rules (#87), checked with validateSync (no database).
import mongoose from 'mongoose';
import Event from '@/models/Event';

const base = () => ({
  userId: new mongoose.Types.ObjectId(),
  title: 'Review',
  start: new Date('2026-12-07T09:00:00Z'),
  end: new Date('2026-12-07T10:00:00Z'),
});

const errorsOf = (fields) =>
  Object.keys(new Event(fields).validateSync()?.errors || {});

describe('Event model', () => {
  it('accepts a valid event and applies defaults', () => {
    const event = new Event(base());
    expect(event.validateSync()).toBeUndefined();
    expect(event.allDay).toBe(false);
    expect(event.color).toBe('blue');
    expect(event.reminder).toBeNull();
  });

  it('trims the title', () => {
    expect(new Event({ ...base(), title: '  Review  ' }).title).toBe('Review');
  });

  it.each([
    ['userId', { userId: undefined }],
    ['title', { title: '' }],
    ['title', { title: 'x'.repeat(201) }],
    ['end', { end: new Date('2026-12-07T08:00:00Z') }],
    ['color', { color: 'neon' }],
    ['reminder', { reminder: -1 }],
    ['reminder', { reminder: 1.5 }],
  ])('rejects an invalid %s', (field, patch) => {
    expect(errorsOf({ ...base(), ...patch })).toContain(field);
  });

  it('indexes userId', () => {
    const indexes = Event.schema.indexes().map(([fields]) => fields);
    expect(indexes).toEqual(
      expect.arrayContaining([{ userId: 1 }, { userId: 1, start: 1 }]),
    );
  });
});

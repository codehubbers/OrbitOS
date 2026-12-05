/**
 * @jest-environment node
 */
// Task and TaskList schema rules (#92), checked with validateSync (no
// database).
import mongoose from 'mongoose';
import Task from '@/models/Task';
import TaskList from '@/models/TaskList';
import { LIST_NAME_MAX_LENGTH, TITLE_MAX_LENGTH } from '@/lib/tasks';

const base = () => ({
  userId: new mongoose.Types.ObjectId(),
  title: 'Water the plants',
});

const errorsOf = (Model, fields) =>
  Object.keys(new Model(fields).validateSync()?.errors || {});

describe('Task model', () => {
  it('accepts a valid task and applies defaults', () => {
    const task = new Task(base());

    expect(task.validateSync()).toBeUndefined();
    expect(task).toMatchObject({
      listId: null,
      notes: '',
      done: false,
      dueDate: null,
      allDay: true,
      reminder: null,
      priority: 0,
      order: 0,
    });
  });

  it('trims the title', () => {
    expect(new Task({ ...base(), title: '  Plants  ' }).title).toBe('Plants');
  });

  it.each([
    ['a missing owner', { userId: undefined }, 'userId'],
    ['a missing title', { title: '   ' }, 'title'],
    ['a long title', { title: 'x'.repeat(TITLE_MAX_LENGTH + 1) }, 'title'],
    ['a priority above 3', { priority: 4 }, 'priority'],
    ['a fractional priority', { priority: 1.5 }, 'priority'],
    ['a negative reminder', { reminder: -1 }, 'reminder'],
    ['a fractional reminder', { reminder: 2.5 }, 'reminder'],
  ])('rejects %s', (_, fields, field) => {
    expect(errorsOf(Task, { ...base(), ...fields })).toEqual([field]);
  });
});

describe('TaskList model', () => {
  const owner = () => new mongoose.Types.ObjectId();

  it('accepts a named list and trims the name', () => {
    const list = new TaskList({ userId: owner(), name: '  Work  ' });

    expect(list.validateSync()).toBeUndefined();
    expect(list.name).toBe('Work');
  });

  it.each([
    ['a missing name', { name: '' }, 'name'],
    ['a long name', { name: 'x'.repeat(LIST_NAME_MAX_LENGTH + 1) }, 'name'],
    ['a missing owner', { userId: undefined, name: 'Work' }, 'userId'],
  ])('rejects %s', (_, fields, field) => {
    expect(errorsOf(TaskList, { userId: owner(), ...fields })).toEqual([field]);
  });
});

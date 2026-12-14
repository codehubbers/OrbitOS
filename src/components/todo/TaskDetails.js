// The details editor of a To-Do task (#92), shown under the task when it is
// open. Title and notes save when the field loses focus; the other fields
// save as soon as they change.
import { useId, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import {
  ALL_DAY_REMINDER_CHOICES,
  ALL_DAY_REMINDER_HOUR,
  REMINDER_CHOICES,
  dueFromInputs,
  isTempId,
  toDateInput,
  toTimeInput,
} from '@/lib/todo';
import { NOTES_MAX_LENGTH, PRIORITY_MAX, TITLE_MAX_LENGTH } from '@/lib/tasks';

const PRIORITY_KEYS = [
  'todo.priorityNone',
  'todo.priorityLow',
  'todo.priorityMedium',
  'todo.priorityHigh',
];

function reminderLabel(minutes, allDay, t, locale) {
  if (minutes === null) return t('todo.reminderNone');
  if (minutes === 0) {
    if (!allDay) return t('todo.reminderAtDue');
    const time = new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(2000, 0, 1, ALL_DAY_REMINDER_HOUR));
    return t('todo.reminderOnDay', { time });
  }
  return t(`todo.reminder${minutes}`);
}

function Field({ label, htmlFor, children, className = '' }) {
  return (
    <div className={`flex flex-col gap-1 ${className}`}>
      <label htmlFor={htmlFor} className="text-xs font-medium opacity-70">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * @param {object} props
 * @param {object} props.task
 * @param {object[]} props.lists
 * @param {object} props.theme - theme.app classes
 * @param {(patch: object) => void} props.onUpdate
 * @param {() => void} props.onDelete
 */
export default function TaskDetails({
  task,
  lists,
  theme,
  onUpdate,
  onDelete,
}) {
  const { t, locale } = useI18n();
  const id = useId();
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes || '');
  // Follow changes made elsewhere (a rollback, another field's save).
  const [synced, setSynced] = useState({
    title: task.title,
    notes: task.notes,
  });
  if (synced.title !== task.title || synced.notes !== task.notes) {
    setSynced({ title: task.title, notes: task.notes });
    setTitle(task.title);
    setNotes(task.notes || '');
  }

  const due = task.dueDate ? new Date(task.dueDate) : null;
  const choices = task.allDay ? ALL_DAY_REMINDER_CHOICES : REMINDER_CHOICES;
  // Keep a value set before the task became all-day selectable.
  const reminderChoices = choices.includes(task.reminder)
    ? choices
    : [...choices, task.reminder];
  // A task whose list is gone shows in the Inbox, so the picker says so too.
  const listValue = lists.some((list) => list._id === task.listId)
    ? task.listId
    : '';
  const dateValue = due ? toDateInput(due) : '';
  const timeValue = due && !task.allDay ? toTimeInput(due) : '';
  const input = `w-full rounded-md border px-2 py-1.5 text-sm ${theme.input || ''}`;

  const saveTitle = () => {
    const next = title.trim();
    if (!next) setTitle(task.title);
    else if (next !== task.title) onUpdate({ title: next });
  };
  const saveNotes = () => {
    if (notes !== (task.notes || '')) onUpdate({ notes });
  };
  const setDue = (date, time) => {
    const next = dueFromInputs(date, time);
    onUpdate(next.dueDate ? next : { ...next, reminder: null });
  };

  return (
    <div
      data-task-details
      role="group"
      aria-label={t('todo.details')}
      className="grid grid-cols-2 gap-3 px-3 pb-3 pl-9 pt-1"
    >
      <Field
        label={t('todo.title')}
        htmlFor={`${id}-title`}
        className="col-span-2"
      >
        <input
          id={`${id}-title`}
          className={input}
          value={title}
          maxLength={TITLE_MAX_LENGTH}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={saveTitle}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setTitle(task.title);
          }}
        />
      </Field>
      <Field
        label={t('todo.notes')}
        htmlFor={`${id}-notes`}
        className="col-span-2"
      >
        <textarea
          id={`${id}-notes`}
          className={`${input} min-h-[4.5rem] resize-y`}
          value={notes}
          maxLength={NOTES_MAX_LENGTH}
          onChange={(e) => setNotes(e.target.value)}
          onBlur={saveNotes}
        />
      </Field>
      <Field label={t('todo.dueDate')} htmlFor={`${id}-date`}>
        <input
          id={`${id}-date`}
          type="date"
          className={input}
          value={dateValue}
          onChange={(e) => setDue(e.target.value, timeValue)}
        />
      </Field>
      <Field label={t('todo.dueTime')} htmlFor={`${id}-time`}>
        <input
          id={`${id}-time`}
          type="time"
          className={input}
          value={timeValue}
          disabled={!due}
          onChange={(e) => setDue(dateValue, e.target.value)}
        />
      </Field>
      <Field label={t('todo.reminder')} htmlFor={`${id}-reminder`}>
        <select
          id={`${id}-reminder`}
          className={input}
          value={task.reminder === null ? '' : String(task.reminder)}
          disabled={!due}
          onChange={(e) =>
            onUpdate({
              reminder: e.target.value === '' ? null : Number(e.target.value),
            })
          }
        >
          {reminderChoices.map((minutes) => (
            <option
              key={String(minutes)}
              value={minutes === null ? '' : minutes}
            >
              {reminderLabel(minutes, task.allDay, t, locale)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('todo.priority')} htmlFor={`${id}-priority`}>
        <select
          id={`${id}-priority`}
          className={input}
          value={task.priority ?? 0}
          onChange={(e) => onUpdate({ priority: Number(e.target.value) })}
        >
          {PRIORITY_KEYS.slice(0, PRIORITY_MAX + 1).map((key, level) => (
            <option key={key} value={level}>
              {t(key)}
            </option>
          ))}
        </select>
      </Field>
      <Field label={t('todo.list')} htmlFor={`${id}-list`}>
        <select
          id={`${id}-list`}
          className={input}
          value={listValue}
          onChange={(e) => onUpdate({ listId: e.target.value || null })}
        >
          <option value="">{t('todo.inbox')}</option>
          {lists
            .filter((list) => !isTempId(list._id))
            .map((list) => (
              <option key={list._id} value={list._id}>
                {list.name}
              </option>
            ))}
        </select>
      </Field>
      <div className="flex items-end justify-end gap-2">
        {due && (
          <button
            type="button"
            onClick={() => setDue('', '')}
            className={`rounded-md px-2 py-1.5 text-sm ${theme.button_subtle_hover || ''}`}
          >
            {t('todo.clearDue')}
          </button>
        )}
        <button
          type="button"
          onClick={onDelete}
          className="rounded-md px-2 py-1.5 text-sm font-medium text-rose-600 hover:bg-rose-500/10"
        >
          {t('todo.deleteTask')}
        </button>
      </div>
    </div>
  );
}

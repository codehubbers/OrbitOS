// src/pages/apps/todo.js
//
// To-Do (#92): tasks in an Inbox and the user's own lists, with due dates,
// priorities and reminders. Today gathers what's due across all lists.
// Tasks drag to reorder (Framer Motion Reorder) or move with Alt+Up/Down,
// and the order is saved through /api/tasks/order. Every change shows at
// once and rolls back if the server refuses it (src/hooks/useTasks.js).
// Reminders are shown from the Desktop (src/components/TaskReminders.js),
// so they also fire with this window closed.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { MotionConfig, Reorder } from 'framer-motion';
import { useTheme } from '@/context/ThemeContext';
import { useI18n } from '@/context/I18nContext';
import useTasks from '@/hooks/useTasks';
import TaskDetails from '@/components/todo/TaskDetails';
import TaskRow from '@/components/todo/TaskRow';
import TodoSidebar from '@/components/todo/TodoSidebar';
import ViewHeader from '@/components/todo/ViewHeader';
import { TITLE_MAX_LENGTH } from '@/lib/tasks';
import {
  VIEW_INBOX,
  VIEW_TODAY,
  dueFromInputs,
  homeListId,
  idsForSave,
  isTempId,
  listKey,
  moveId,
  tasksInView,
  toDateInput,
  viewCounts,
} from '@/lib/todo';

// Due labels ("Today", "Overdue") are re-read this often.
const CLOCK_TICK_MS = 60 * 1000;

function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), CLOCK_TICK_MS);
    return () => clearInterval(timer);
  }, []);
  return now;
}

function loadErrorKey(status) {
  if (status === 401) return 'todo.errors.signIn';
  if (status === 503) return 'todo.errors.unavailable';
  if (status === 0) return 'todo.errors.offline';
  return 'todo.errors.load';
}

const EMPTY_KEYS = {
  [VIEW_INBOX]: 'todo.emptyInbox',
  [VIEW_TODAY]: 'todo.emptyToday',
};

function AddTaskForm({ theme, disabled, onAdd }) {
  const { t } = useI18n();
  const inputId = useId();
  const [title, setTitle] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    setTitle('');
    const saved = await onAdd(trimmed);
    // Give the typed title back if it couldn't be saved.
    if (!saved) setTitle((current) => current || trimmed);
  };

  return (
    <form onSubmit={submit} className="px-6 pb-3">
      <label htmlFor={inputId} className="sr-only">
        {t('todo.addTask')}
      </label>
      <div
        className={`flex items-center gap-2 rounded-lg border px-3 py-2 shadow-sm focus-within:ring-2 focus-within:ring-blue-500/40 ${theme.input || ''}`}
      >
        <span aria-hidden="true" className="text-lg leading-none opacity-50">
          +
        </span>
        <input
          id={inputId}
          value={title}
          disabled={disabled}
          maxLength={TITLE_MAX_LENGTH}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={t('todo.addTaskPlaceholder')}
          className="min-w-0 flex-1 bg-transparent text-sm outline-none"
        />
        <button
          type="submit"
          disabled={disabled || !title.trim()}
          className="rounded-md bg-blue-600 px-3 py-1 text-sm font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-40"
        >
          {t('todo.add')}
        </button>
      </div>
    </form>
  );
}

/**
 * The open tasks of a view. Where the order can change they sit in a
 * Reorder.Group: the drag only rearranges a draft, which is saved when the
 * drag ends.
 */
function ActiveTasks({ tasks, reorderable, renderRow, onCommit }) {
  const [draft, setDraft] = useState(null);
  const draftRef = useRef(null);
  const ids = tasks.map((task) => String(task._id));
  const byId = new Map(tasks.map((task) => [String(task._id), task]));

  if (!reorderable) {
    return <ul className="space-y-0.5">{tasks.map((t) => renderRow(t))}</ul>;
  }

  // Tasks added or removed mid-drag still show up (or go) right away.
  const shown = draft
    ? [
        ...draft.filter((id) => byId.has(id)),
        ...ids.filter((id) => !draft.includes(id)),
      ]
    : ids;

  const onReorder = (next) => {
    draftRef.current = next;
    setDraft(next);
  };
  const onDragEnd = () => {
    const next = draftRef.current;
    draftRef.current = null;
    setDraft(null);
    if (next && next.join() !== ids.join()) onCommit(next);
  };

  return (
    <Reorder.Group
      as="ul"
      axis="y"
      values={shown}
      onReorder={onReorder}
      className="space-y-0.5"
    >
      {shown.map((id) =>
        renderRow(byId.get(id), {
          reorderable: true,
          onDragEnd,
          onMove: (delta) => {
            const next = moveId(ids, id, delta);
            if (next) onCommit(next);
          },
        }),
      )}
    </Reorder.Group>
  );
}

function Message({ theme, children }) {
  return (
    <div
      className={`flex h-full flex-col items-center justify-center gap-3 p-6 text-center ${theme.bg || ''} ${theme.text || ''}`}
    >
      {children}
    </div>
  );
}

export default function TodoApp() {
  const { theme } = useTheme();
  const app = theme?.app || {};
  const { t, locale } = useI18n();
  const {
    status,
    loadError,
    tasks,
    lists,
    error,
    clearError,
    reload,
    addTask,
    updateTask,
    deleteTask,
    saveOrder,
    addList,
    renameList,
    deleteList,
  } = useTasks();
  const now = useNow();
  const titleId = useId();
  const [selected, setSelected] = useState(VIEW_INBOX);
  const [openId, setOpenId] = useState(null);

  const list = lists.find((l) => l._id === selected) || null;
  // A list deleted (here or elsewhere) falls back to the Inbox.
  const view =
    selected === VIEW_INBOX || selected === VIEW_TODAY || list
      ? selected
      : VIEW_INBOX;
  const { active, done } = useMemo(
    () => tasksInView(tasks, view, lists, now),
    [tasks, view, lists, now],
  );
  const counts = useMemo(
    () => viewCounts(tasks, lists, now),
    [tasks, lists, now],
  );
  const listNames = useMemo(
    () => new Map(lists.map((l) => [String(l._id), l.name])),
    [lists],
  );

  if (status === 'loading') {
    return (
      <Message theme={app}>
        <p role="status" className={app.text_subtle}>
          {t('todo.loading')}
        </p>
      </Message>
    );
  }
  if (status === 'error') {
    return (
      <Message theme={app}>
        <p role="alert">{t(loadErrorKey(loadError), { status: loadError })}</p>
        {loadError !== 401 && (
          <button
            type="button"
            onClick={reload}
            className={`rounded-md px-3 py-1.5 text-sm ${app.button || ''}`}
          >
            {t('todo.retry')}
          </button>
        )}
      </Message>
    );
  }

  const listIdOfView = view === VIEW_INBOX ? null : view;
  // Tasks whose list is gone show in the Inbox but aren't stored in it, so
  // they sit below the Inbox's own tasks and don't take part in its order.
  const strays =
    view === VIEW_INBOX
      ? active.filter((task) => listKey(task.listId) !== null)
      : [];
  const inView = strays.length
    ? active.filter((task) => !strays.includes(task))
    : active;
  const reorderable =
    view !== VIEW_TODAY &&
    !isTempId(view) &&
    !inView.some((task) => task.pending);

  const onAdd = (title) => {
    // A task added in Today is due today and lives in the Inbox.
    return addTask(
      view === VIEW_TODAY
        ? { title, listId: null, ...dueFromInputs(toDateInput(now), '') }
        : { title, listId: listIdOfView },
    );
  };

  const onAddList = async (name) => {
    const saved = await addList(name);
    if (saved) setSelected(saved._id);
  };

  const listIds = new Set(listNames.keys());
  const renderRow = (task, extra = {}) => (
    <TaskRow
      key={task._id}
      task={task}
      now={now}
      theme={app}
      open={openId === task._id}
      listName={
        view === VIEW_TODAY
          ? listNames.get(homeListId(task, listIds))
          : undefined
      }
      onToggleOpen={() =>
        setOpenId((current) => (current === task._id ? null : task._id))
      }
      onToggleDone={() => updateTask(task._id, { done: !task.done })}
      {...extra}
    >
      {openId === task._id && (
        <TaskDetails
          task={task}
          lists={lists}
          theme={app}
          onUpdate={(patch) => updateTask(task._id, patch)}
          onDelete={() => {
            setOpenId(null);
            deleteTask(task._id);
          }}
        />
      )}
    </TaskRow>
  );

  const title =
    view === VIEW_INBOX
      ? t('todo.inbox')
      : view === VIEW_TODAY
        ? t('todo.today')
        : list.name;
  const subtitle =
    view === VIEW_TODAY
      ? new Intl.DateTimeFormat(locale, {
          weekday: 'long',
          month: 'long',
          day: 'numeric',
        }).format(now)
      : t('todo.openCount', { count: active.length });

  return (
    <MotionConfig reducedMotion="user">
      <div className={`flex h-full min-h-0 ${app.bg || ''} ${app.text || ''}`}>
        <TodoSidebar
          view={view}
          lists={lists}
          counts={counts}
          theme={app}
          onSelect={(next) => {
            setSelected(next);
            setOpenId(null);
          }}
          onAddList={onAddList}
        />
        <section
          aria-labelledby={titleId}
          className="flex min-h-0 min-w-0 flex-1 flex-col"
        >
          <ViewHeader
            titleId={titleId}
            title={title}
            subtitle={subtitle}
            list={list}
            theme={app}
            onRename={(name) => renameList(list._id, name)}
            onDelete={() => deleteList(list._id)}
          />
          {error && (
            <div
              key={error.id}
              role="alert"
              className="mx-6 mb-3 flex items-center justify-between gap-3 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-sm"
            >
              <span>{t(error.key)}</span>
              <button
                type="button"
                onClick={clearError}
                className="shrink-0 font-medium underline-offset-2 hover:underline"
              >
                {t('todo.dismiss')}
              </button>
            </div>
          )}
          <AddTaskForm theme={app} disabled={isTempId(view)} onAdd={onAdd} />
          <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6">
            {active.length === 0 && (
              <p
                className={`px-2 py-8 text-center text-sm ${app.text_subtle || ''}`}
              >
                {t(EMPTY_KEYS[view] || 'todo.emptyList')}
              </p>
            )}
            {inView.length > 0 && (
              <ActiveTasks
                key={view}
                tasks={inView}
                reorderable={reorderable}
                renderRow={renderRow}
                onCommit={(activeIds) =>
                  saveOrder(
                    listIdOfView,
                    idsForSave(tasks, listIdOfView, activeIds),
                  )
                }
              />
            )}
            {strays.length > 0 && (
              <ul className="mt-0.5 space-y-0.5">
                {strays.map((task) => renderRow(task))}
              </ul>
            )}
            {done.length > 0 && (
              <details className="mt-4">
                <summary
                  className={`cursor-pointer select-none px-2 py-1 text-sm font-medium ${app.text_subtle || ''}`}
                >
                  {t('todo.completed', { count: done.length })}
                </summary>
                <ul className="mt-1 space-y-0.5">
                  {done.map((task) => renderRow(task))}
                </ul>
              </details>
            )}
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}

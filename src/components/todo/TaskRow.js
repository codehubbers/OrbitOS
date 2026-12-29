// One task in the To-Do app (#92): tick box, title, due date, priority, and
// the details editor when open. In a list that can be reordered it drags by
// its handle (Framer Motion Reorder) or moves with Alt+Up / Alt+Down.
import { Reorder, useDragControls } from 'framer-motion';
import { useI18n } from '@/context/I18nContext';
import { dueStatus } from '@/lib/todo';

const PRIORITY_STYLES = {
  1: { marks: '!', color: 'text-sky-500', label: 'todo.priorityLow' },
  2: { marks: '!!', color: 'text-amber-500', label: 'todo.priorityMedium' },
  3: { marks: '!!!', color: 'text-rose-500', label: 'todo.priorityHigh' },
};

const DUE_STYLES = {
  overdue: 'text-rose-500 font-medium',
  today: 'text-blue-500 font-medium',
  tomorrow: '',
  later: '',
};

function dueLabel(task, status, t, locale) {
  const due = new Date(task.dueDate);
  let day;
  if (status === 'today') day = t('todo.dueToday');
  else if (status === 'tomorrow') day = t('todo.dueTomorrow');
  else {
    day = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(due);
  }
  if (task.allDay) return day;
  const time = new Intl.DateTimeFormat(locale, {
    hour: '2-digit',
    minute: '2-digit',
  }).format(due);
  return `${day}, ${time}`;
}

function Checkbox({ checked, disabled, label, onChange }) {
  return (
    <span className="relative mt-0.5 inline-flex h-5 w-5 shrink-0">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
        aria-label={label}
        className="peer h-5 w-5 cursor-pointer appearance-none rounded-full border-2 border-current opacity-50 transition hover:opacity-90 checked:border-emerald-500 checked:bg-emerald-500 checked:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-default"
      />
      <svg
        viewBox="0 0 16 16"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 m-auto h-3 w-3 text-white opacity-0 peer-checked:opacity-100"
      >
        <path
          d="M3 8.5l3 3 7-7"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </span>
  );
}

function GripIcon() {
  return (
    <svg viewBox="0 0 10 16" aria-hidden="true" className="h-4 w-2.5">
      {[3, 8, 13].map((y) =>
        [2.5, 7.5].map((x) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" fill="currentColor" />
        )),
      )}
    </svg>
  );
}

/**
 * @param {object} props
 * @param {object} props.task
 * @param {Date} props.now
 * @param {boolean} props.reorderable - inside a Reorder.Group
 * @param {boolean} props.open - details editor shown
 * @param {string} [props.listName] - shown in views that mix lists (Today)
 * @param {object} props.theme - theme.app classes
 * @param {() => void} props.onToggleOpen
 * @param {() => void} props.onToggleDone
 * @param {(delta: number) => void} [props.onMove]
 * @param {() => void} [props.onDragEnd]
 * @param {React.ReactNode} [props.children] - the details editor
 */
export default function TaskRow({
  task,
  now,
  reorderable,
  open,
  listName,
  theme,
  onToggleOpen,
  onToggleDone,
  onMove,
  onDragEnd,
  children,
}) {
  const { t, locale } = useI18n();
  const controls = useDragControls();
  const status = task.done ? null : dueStatus(task, now);
  const priority = PRIORITY_STYLES[task.priority];
  const pending = Boolean(task.pending);
  const canMove = reorderable && !pending;

  const onKeyDown = (event) => {
    if (!canMove || !event.altKey) return;
    if (event.target.closest('[data-task-details]')) return;
    const delta = { ArrowUp: -1, ArrowDown: 1 }[event.key];
    if (!delta) return;
    event.preventDefault();
    const focused = event.target;
    onMove(delta);
    // Keep focus on the control that moved with the task.
    requestAnimationFrame(() => {
      if (focused.isConnected) focused.focus();
    });
  };

  const rowClass = `group rounded-lg transition-colors ${
    open ? 'bg-gray-500/10' : theme.button_subtle_hover || ''
  } ${pending ? 'opacity-60' : ''}`;
  const content = (
    <>
      <div className="flex items-start gap-2 px-2 py-2">
        {reorderable && (
          <button
            type="button"
            aria-label={t('todo.moveTask', { title: task.title })}
            aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown"
            title={t('todo.moveHint')}
            disabled={!canMove}
            onPointerDown={(event) => canMove && controls.start(event)}
            className={`mt-0.5 flex h-5 w-4 shrink-0 cursor-grab touch-none items-center justify-center rounded opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-60 active:cursor-grabbing disabled:cursor-default ${theme.text_subtle || ''}`}
          >
            <GripIcon />
          </button>
        )}
        <Checkbox
          checked={Boolean(task.done)}
          disabled={pending}
          label={t('todo.markDone', { title: task.title })}
          onChange={onToggleDone}
        />
        <button
          type="button"
          onClick={onToggleOpen}
          aria-expanded={open}
          aria-keyshortcuts={canMove ? 'Alt+ArrowUp Alt+ArrowDown' : undefined}
          disabled={pending}
          className="min-w-0 flex-1 rounded text-start focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          <span
            className={`block truncate ${task.done ? `line-through ${theme.text_subtle || ''}` : ''}`}
          >
            {task.title}
          </span>
          {(status || priority || listName || task.notes) && (
            <span
              className={`mt-0.5 flex flex-wrap items-center gap-x-2 text-xs ${theme.text_subtle || ''}`}
            >
              {priority && (
                <span className={`font-bold ${priority.color}`}>
                  <span aria-hidden="true">{priority.marks}</span>
                  <span className="sr-only">{t(priority.label)}</span>
                </span>
              )}
              {status && (
                <span className={DUE_STYLES[status]}>
                  {status === 'overdue' && (
                    <span className="sr-only">{t('todo.overdue')}: </span>
                  )}
                  {dueLabel(task, status, t, locale)}
                </span>
              )}
              {listName && <span>{listName}</span>}
              {task.notes && (
                <span aria-label={t('todo.hasNotes')} role="img">
                  ≡
                </span>
              )}
            </span>
          )}
        </button>
      </div>
      {open && children}
    </>
  );

  if (!reorderable) {
    return <li className={rowClass}>{content}</li>;
  }
  return (
    <Reorder.Item
      as="li"
      value={String(task._id)}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDragEnd}
      onKeyDown={onKeyDown}
      className={`${rowClass} relative`}
    >
      {content}
    </Reorder.Item>
  );
}

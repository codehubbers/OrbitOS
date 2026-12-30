// Calendar app (#87): month, week and day views of the signed-in user's
// events, with a dialog to create, edit and delete them. Events are stored
// in UTC by /api/events and shown here in local time. Reminders are
// scheduled by useEventReminders (mounted from the Desktop), which this app
// pokes after every change.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { useTheme } from '@/context/ThemeContext';
import { useI18n } from '@/context/I18nContext';
import { notifyEventsChanged } from '@/hooks/useEventReminders';
import {
  DEFAULT_EVENT_COLOR,
  EVENT_COLORS,
  TITLE_MAX_LENGTH,
} from '@/lib/calendarEvents';
import {
  addDays,
  addMonths,
  endOfDay,
  eventsOnDay,
  fromInputValue,
  isSameDay,
  monthWeeks,
  startOfDay,
  startOfWeek,
  toDateInput,
  toDateTimeInput,
  weekdayNames,
} from '@/lib/calendarDates';

// Swatches with white text stay readable on light and dark themes alike.
const COLOR_CLASSES = {
  blue: 'bg-blue-600',
  green: 'bg-green-700',
  red: 'bg-red-600',
  orange: 'bg-orange-600',
  purple: 'bg-purple-600',
  teal: 'bg-teal-700',
  gray: 'bg-gray-600',
};

const REMINDER_OPTIONS = [null, 0, 5, 10, 15, 30, 60, 120, 1440];
const VIEWS = ['month', 'week', 'day'];
const MAX_CHIPS = 3;

const focusRing =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-blue-500';
const subtleBorder = 'border-gray-500/30';

/** Visible date range for a view, in local time. */
function viewRange(view, cursor) {
  if (view === 'day')
    return { start: startOfDay(cursor), end: endOfDay(cursor) };
  if (view === 'week') {
    const start = startOfWeek(cursor);
    return { start, end: endOfDay(addDays(start, 6)) };
  }
  const weeks = monthWeeks(cursor.getFullYear(), cursor.getMonth());
  return { start: weeks[0][0], end: endOfDay(weeks[5][6]) };
}

const dayKey = (date) => toDateInput(date);

// Same day number in another month, clamped (Jan 31 + 1 month = Feb 28/29).
const shiftMonthKeepDay = (date, months) => {
  const first = addMonths(date, months);
  const lastDay = new Date(
    first.getFullYear(),
    first.getMonth() + 1,
    0,
  ).getDate();
  return new Date(
    first.getFullYear(),
    first.getMonth(),
    Math.min(date.getDate(), lastDay),
  );
};

function draftFor(day, event) {
  if (event) {
    const start = new Date(event.start);
    const end = new Date(event.end);
    const fmt = event.allDay ? toDateInput : toDateTimeInput;
    return {
      _id: event._id,
      title: event.title,
      allDay: Boolean(event.allDay),
      start: fmt(start),
      end: fmt(end),
      color: event.color || DEFAULT_EVENT_COLOR,
      reminder: event.reminder ?? null,
    };
  }
  // New event: next full hour today, otherwise 09:00 on the chosen day.
  const now = new Date();
  const start = isSameDay(day, now)
    ? new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate(),
        now.getHours() + 1,
      )
    : new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9);
  return {
    title: '',
    allDay: false,
    start: toDateTimeInput(start),
    end: toDateTimeInput(new Date(start.getTime() + 60 * 60 * 1000)),
    color: DEFAULT_EVENT_COLOR,
    reminder: 10,
  };
}

/** Validates a draft; returns { body } or { error } (an i18n key). */
function draftToBody(draft) {
  const title = draft.title.trim();
  if (!title) return { error: 'calendar.titleRequired', field: 'title' };
  let start = fromInputValue(draft.start);
  let end = fromInputValue(draft.end);
  if (!start || !end) return { error: 'calendar.invalidDate', field: 'start' };
  if (draft.allDay) {
    start = startOfDay(start);
    end = endOfDay(end);
  }
  if (end < start) return { error: 'calendar.endBeforeStart', field: 'end' };
  return {
    body: {
      title,
      allDay: draft.allDay,
      start: start.toISOString(),
      end: end.toISOString(),
      color: draft.color,
      reminder: draft.reminder,
    },
  };
}

function EventDialog({
  draft,
  setDraft,
  onSave,
  onDelete,
  onClose,
  busy,
  error,
}) {
  const { t } = useI18n();
  const { theme } = useTheme();
  const titleRef = useRef(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const isNew = !draft._id;
  const headingId = 'calendar-event-dialog-title';

  useEffect(() => {
    titleRef.current?.focus();
  }, []);

  const update = (patch) => setDraft((d) => ({ ...d, ...patch }));

  const toggleAllDay = (allDay) => {
    const convert = (value) => {
      const date = fromInputValue(value);
      if (!date) return value;
      return allDay ? toDateInput(date) : toDateTimeInput(date);
    };
    setDraft((d) => {
      if (allDay)
        return { ...d, allDay, start: convert(d.start), end: convert(d.end) };
      // Back to timed: 09:00–10:00 on the chosen start day.
      const day = fromInputValue(d.start) || new Date();
      const start = new Date(
        day.getFullYear(),
        day.getMonth(),
        day.getDate(),
        9,
      );
      const endDay = fromInputValue(d.end) || day;
      const end = new Date(
        endDay.getFullYear(),
        endDay.getMonth(),
        endDay.getDate(),
        isSameDay(endDay, day) ? 10 : 9,
      );
      return {
        ...d,
        allDay,
        start: toDateTimeInput(start),
        end: toDateTimeInput(end),
      };
    });
  };

  const reminderLabel = (minutes) => {
    if (minutes === null) return t('calendar.reminderNone');
    if (minutes === 0) return t('calendar.reminderAtStart');
    if (minutes === 1440) return t('calendar.reminderDayBefore');
    if (minutes >= 60 && minutes % 60 === 0) {
      return t('calendar.reminderHoursBefore', { hours: minutes / 60 });
    }
    return t('calendar.reminderMinutesBefore', { minutes });
  };

  const input = `w-full rounded border px-2 py-1 text-sm ${theme.app.input} ${focusRing}`;
  const label = 'block text-xs font-medium mb-1';

  return (
    <div
      className="absolute inset-0 z-20 flex items-center justify-center bg-black/40 p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        className={`w-full max-w-sm rounded-lg border ${subtleBorder} p-4 shadow-xl ${theme.app.bg} ${theme.app.text}`}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            onClose();
          }
        }}
        onSubmit={(e) => {
          e.preventDefault();
          onSave();
        }}
      >
        <h2 id={headingId} className="mb-3 text-lg font-semibold">
          {isNew ? t('calendar.newEvent') : t('calendar.editEvent')}
        </h2>

        <div className="space-y-3">
          <div>
            <label htmlFor="calendar-event-title" className={label}>
              {t('calendar.eventTitle')}
            </label>
            <input
              id="calendar-event-title"
              ref={titleRef}
              type="text"
              maxLength={TITLE_MAX_LENGTH}
              value={draft.title}
              onChange={(e) => update({ title: e.target.value })}
              aria-invalid={error?.field === 'title' || undefined}
              className={input}
            />
          </div>

          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.allDay}
              onChange={(e) => toggleAllDay(e.target.checked)}
              className={focusRing}
            />
            {t('calendar.allDay')}
          </label>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="calendar-event-start" className={label}>
                {t('calendar.start')}
              </label>
              <input
                id="calendar-event-start"
                type={draft.allDay ? 'date' : 'datetime-local'}
                value={draft.start}
                onChange={(e) => update({ start: e.target.value })}
                aria-invalid={error?.field === 'start' || undefined}
                className={input}
              />
            </div>
            <div>
              <label htmlFor="calendar-event-end" className={label}>
                {t('calendar.end')}
              </label>
              <input
                id="calendar-event-end"
                type={draft.allDay ? 'date' : 'datetime-local'}
                value={draft.end}
                onChange={(e) => update({ end: e.target.value })}
                aria-invalid={error?.field === 'end' || undefined}
                className={input}
              />
            </div>
          </div>

          <fieldset>
            <legend className={label}>{t('calendar.color')}</legend>
            <div className="flex flex-wrap gap-2">
              {EVENT_COLORS.map((color) => (
                <label
                  key={color}
                  className="relative cursor-pointer"
                  title={t(`calendar.colors.${color}`)}
                >
                  <input
                    type="radio"
                    name="calendar-event-color"
                    value={color}
                    checked={draft.color === color}
                    onChange={() => update({ color })}
                    className="peer sr-only"
                  />
                  <span className="sr-only">
                    {t(`calendar.colors.${color}`)}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`block h-6 w-6 rounded-full ${COLOR_CLASSES[color]} peer-checked:ring-2 peer-checked:ring-offset-2 peer-checked:ring-blue-400 peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-blue-500`}
                  />
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <label htmlFor="calendar-event-reminder" className={label}>
              {t('calendar.reminder')}
            </label>
            <select
              id="calendar-event-reminder"
              value={draft.reminder === null ? '' : String(draft.reminder)}
              onChange={(e) =>
                update({
                  reminder:
                    e.target.value === '' ? null : Number(e.target.value),
                })
              }
              className={input}
            >
              {REMINDER_OPTIONS.map((minutes) => (
                <option
                  key={String(minutes)}
                  value={minutes === null ? '' : minutes}
                >
                  {reminderLabel(minutes)}
                </option>
              ))}
            </select>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-500">
              {t(error.key)}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div>
            {!isNew &&
              (confirmingDelete ? (
                <span className="flex items-center gap-2 text-sm">
                  {t('calendar.confirmDelete')}
                  <button
                    type="button"
                    onClick={onDelete}
                    disabled={busy}
                    className={`rounded bg-red-600 px-2 py-1 text-white hover:bg-red-700 ${focusRing}`}
                  >
                    {t('calendar.delete')}
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className={`rounded px-2 py-1 text-sm text-red-500 hover:bg-red-500/10 ${focusRing}`}
                >
                  {t('calendar.delete')}
                </button>
              ))}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              className={`rounded px-3 py-1 text-sm ${theme.app.button} ${focusRing}`}
            >
              {t('calendar.cancel')}
            </button>
            <button
              type="submit"
              disabled={busy}
              className={`rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700 disabled:opacity-60 ${focusRing}`}
            >
              {t('calendar.save')}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function EventChip({ event, onOpen, timeLabel, tabIndex, compact = false }) {
  return (
    <button
      type="button"
      tabIndex={tabIndex}
      onClick={(e) => {
        e.stopPropagation();
        onOpen(event);
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`block w-full truncate rounded px-1.5 text-start text-white ${
        compact ? 'text-[11px] leading-4' : 'py-1 text-sm'
      } ${COLOR_CLASSES[event.color] || COLOR_CLASSES.blue} hover:brightness-110 ${focusRing}`}
      title={`${timeLabel(event)} ${event.title}`}
    >
      <span className="opacity-90">{timeLabel(event)}</span> {event.title}
    </button>
  );
}

function MonthView({
  cursor,
  setCursor,
  events,
  onNew,
  onOpen,
  onShowDay,
  timeLabel,
}) {
  const { t, locale, dir } = useI18n();
  const { theme } = useTheme();
  const gridRef = useRef(null);
  const keyboardMoved = useRef(false);
  const weeks = monthWeeks(cursor.getFullYear(), cursor.getMonth());
  const shortDays = weekdayNames(locale, 'short');
  const longDays = weekdayNames(locale, 'long');
  const today = new Date();
  const fullDate = new Intl.DateTimeFormat(locale, { dateStyle: 'full' });
  const monthTitle = new Intl.DateTimeFormat(locale, {
    month: 'long',
    year: 'numeric',
  }).format(cursor);

  // Roving focus: after an arrow key, move DOM focus to the new cell.
  useEffect(() => {
    if (!keyboardMoved.current) return;
    keyboardMoved.current = false;
    gridRef.current?.querySelector(`[data-date="${dayKey(cursor)}"]`)?.focus();
  }, [cursor]);

  const onKeyDown = (e) => {
    const horizontalStep = dir === 'rtl' ? -1 : 1;
    const moves = {
      ArrowLeft: () => addDays(cursor, -horizontalStep),
      ArrowRight: () => addDays(cursor, horizontalStep),
      ArrowUp: () => addDays(cursor, -7),
      ArrowDown: () => addDays(cursor, 7),
      Home: () => startOfWeek(cursor),
      End: () => addDays(startOfWeek(cursor), 6),
      PageUp: () => shiftMonthKeepDay(cursor, -1),
      PageDown: () => shiftMonthKeepDay(cursor, 1),
    };
    if (moves[e.key]) {
      e.preventDefault();
      keyboardMoved.current = true;
      setCursor(moves[e.key]());
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onNew(cursor);
    }
  };

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={monthTitle}
      className="flex h-full min-h-0 flex-col"
      onKeyDown={onKeyDown}
    >
      <div role="row" className={`grid grid-cols-7 border-b ${subtleBorder}`}>
        {shortDays.map((day, i) => (
          <div
            key={day}
            role="columnheader"
            aria-label={longDays[i]}
            className={`py-1 text-center text-xs font-medium ${theme.app.text_subtle}`}
          >
            {day}
          </div>
        ))}
      </div>
      <div className="grid min-h-0 flex-1 grid-rows-6">
        {weeks.map((week) => (
          <div
            key={dayKey(week[0])}
            role="row"
            className={`grid min-h-0 grid-cols-7 border-b ${subtleBorder}`}
          >
            {week.map((day) => {
              const dayEvents = eventsOnDay(events, day);
              const isCursor = isSameDay(day, cursor);
              const isToday = isSameDay(day, today);
              const inMonth = day.getMonth() === cursor.getMonth();
              const hidden = dayEvents.length - MAX_CHIPS;
              return (
                <div
                  key={dayKey(day)}
                  role="gridcell"
                  data-date={dayKey(day)}
                  tabIndex={isCursor ? 0 : -1}
                  aria-selected={isCursor}
                  aria-current={isToday ? 'date' : undefined}
                  aria-label={`${fullDate.format(day)}${
                    dayEvents.length
                      ? `, ${dayEvents.map((ev) => ev.title).join(', ')}`
                      : ''
                  }`}
                  onClick={() => setCursor(day)}
                  onDoubleClick={() => onNew(day)}
                  className={`min-h-0 overflow-hidden border-e p-1 ${subtleBorder} ${
                    inMonth ? '' : 'opacity-50'
                  } ${isCursor ? 'bg-blue-500/10' : ''} ${focusRing}`}
                >
                  <div className="mb-0.5 flex justify-end">
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                        isToday ? 'bg-blue-600 font-semibold text-white' : ''
                      }`}
                    >
                      {day.getDate()}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    {dayEvents.slice(0, MAX_CHIPS).map((event) => (
                      <EventChip
                        key={event._id}
                        event={event}
                        onOpen={onOpen}
                        timeLabel={timeLabel}
                        tabIndex={isCursor ? 0 : -1}
                        compact
                      />
                    ))}
                    {hidden > 0 && (
                      <button
                        type="button"
                        tabIndex={isCursor ? 0 : -1}
                        onClick={(e) => {
                          e.stopPropagation();
                          onShowDay(day);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        className={`w-full rounded px-1 text-start text-[11px] ${theme.app.button_subtle_hover} ${focusRing}`}
                      >
                        {t('calendar.more', { count: hidden })}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

function DayColumn({
  day,
  events,
  onNew,
  onOpen,
  onShowDay,
  timeLabel,
  heading,
}) {
  const { t, locale, dir } = useI18n();
  const { theme } = useTheme();
  const dayEvents = eventsOnDay(events, day);
  const isToday = isSameDay(day, new Date());
  return (
    <section
      aria-label={new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(
        day,
      )}
      className={`flex min-h-0 flex-col border-e p-2 ${subtleBorder}`}
    >
      <div className="mb-2 flex items-center justify-between gap-1">
        {onShowDay ? (
          <button
            type="button"
            onClick={() => onShowDay(day)}
            className={`rounded px-1 text-sm font-medium ${theme.app.button_subtle_hover} ${focusRing}`}
            aria-current={isToday ? 'date' : undefined}
          >
            <span className={isToday ? 'text-blue-500' : ''}>{heading}</span>
          </button>
        ) : (
          <h3 className="text-sm font-medium">{heading}</h3>
        )}
        <button
          type="button"
          onClick={() => onNew(day)}
          aria-label={`${t('calendar.newEvent')}: ${heading}`}
          className={`h-6 w-6 rounded text-sm ${theme.app.button_subtle_hover} ${focusRing}`}
        >
          <span aria-hidden="true">+</span>
        </button>
      </div>
      {dayEvents.length === 0 ? (
        <p className={`text-xs ${theme.app.text_subtle}`}>
          {t('calendar.noEvents')}
        </p>
      ) : (
        <ul className="min-h-0 space-y-1 overflow-y-auto">
          {dayEvents.map((event) => (
            <li key={event._id}>
              <EventChip event={event} onOpen={onOpen} timeLabel={timeLabel} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function Calendar() {
  const { theme } = useTheme();
  const { t, locale, dir } = useI18n();
  const [view, setView] = useState('month');
  const [cursor, setCursor] = useState(() => startOfDay(new Date()));
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState('loading');
  const [draft, setDraft] = useState(null);
  const [dialogError, setDialogError] = useState(null);
  const [busy, setBusy] = useState(false);
  const returnFocus = useRef(null);

  const range = useMemo(() => viewRange(view, cursor), [view, cursor]);
  const fromIso = range.start.toISOString();
  const toIso = range.end.toISOString();

  // Only the newest request may update state, so a slow response for a
  // range the user already paged away from can't overwrite the current view.
  const loadSeq = useRef(0);
  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const isStale = () => seq !== loadSeq.current;
    try {
      const res = await fetch(
        `/api/events?from=${encodeURIComponent(fromIso)}&to=${encodeURIComponent(toIso)}`,
        { credentials: 'include' },
      );
      if (isStale()) return;
      if (res.status === 401) {
        setStatus('unauthorized');
        return;
      }
      if (!res.ok) throw new Error('load failed');
      const data = await res.json();
      if (isStale()) return;
      setEvents(data.events || []);
      setStatus('ready');
    } catch {
      if (!isStale()) setStatus('error');
    }
  }, [fromIso, toIso]);

  useEffect(() => {
    load();
  }, [load]);

  const timeFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit' }),
    [locale],
  );
  const timeLabel = useCallback(
    (event) =>
      event.allDay
        ? t('calendar.allDay')
        : timeFmt.format(new Date(event.start)),
    [t, timeFmt],
  );

  const openDialog = (day, event) => {
    returnFocus.current =
      typeof document !== 'undefined' ? document.activeElement : null;
    setDialogError(null);
    setDraft(draftFor(day, event));
  };
  const closeDialog = () => {
    setDraft(null);
    setDialogError(null);
    returnFocus.current?.focus?.();
  };

  const save = async () => {
    const { body, error, field } = draftToBody(draft);
    if (error) {
      setDialogError({ key: error, field });
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(
        draft._id ? `/api/events/${draft._id}` : '/api/events',
        {
          method: draft._id ? 'PUT' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(body),
        },
      );
      if (!res.ok) throw new Error('save failed');
      closeDialog();
      notifyEventsChanged();
      await load();
    } catch {
      setDialogError({ key: 'calendar.saveError' });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/events/${draft._id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok && res.status !== 404) throw new Error('delete failed');
      closeDialog();
      notifyEventsChanged();
      await load();
    } catch {
      setDialogError({ key: 'calendar.deleteError' });
    } finally {
      setBusy(false);
    }
  };

  const step = (direction) => {
    if (view === 'month') {
      setCursor(addMonths(cursor, direction));
    } else {
      setCursor(addDays(cursor, direction * (view === 'week' ? 7 : 1)));
    }
  };

  const showDay = (day) => {
    setCursor(startOfDay(day));
    setView('day');
  };

  const title = (() => {
    if (view === 'month') {
      return new Intl.DateTimeFormat(locale, {
        month: 'long',
        year: 'numeric',
      }).format(cursor);
    }
    if (view === 'day') {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'full' }).format(
        cursor,
      );
    }
    const fmt = new Intl.DateTimeFormat(locale, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    return `${fmt.format(range.start)} – ${fmt.format(range.end)}`;
  })();

  const toolbarButton = `rounded px-2 py-1 text-sm ${theme.app.toolbarButton} ${focusRing}`;
  const stepLabel = {
    month: ['calendar.previousMonth', 'calendar.nextMonth'],
    week: ['calendar.previous', 'calendar.next'],
    day: ['calendar.previous', 'calendar.next'],
  }[view];

  let body;
  if (status === 'unauthorized') {
    body = <p className="p-4 text-sm">{t('calendar.signInRequired')}</p>;
  } else if (view === 'month') {
    body = (
      <MonthView
        cursor={cursor}
        setCursor={setCursor}
        events={events}
        onNew={(day) => openDialog(day)}
        onOpen={(event) => openDialog(cursor, event)}
        onShowDay={showDay}
        timeLabel={timeLabel}
      />
    );
  } else if (view === 'week') {
    const weekStart = startOfWeek(cursor);
    const headingFmt = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      day: 'numeric',
    });
    body = (
      <div className="grid h-full min-h-0 grid-cols-7">
        {Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map(
          (day) => (
            <DayColumn
              key={dayKey(day)}
              day={day}
              events={events}
              heading={headingFmt.format(day)}
              onNew={(d) => openDialog(d)}
              onOpen={(event) => openDialog(day, event)}
              onShowDay={showDay}
              timeLabel={timeLabel}
            />
          ),
        )}
      </div>
    );
  } else {
    body = (
      <div className="h-full min-h-0">
        <DayColumn
          day={cursor}
          events={events}
          heading={title}
          onNew={(d) => openDialog(d)}
          onOpen={(event) => openDialog(cursor, event)}
          timeLabel={timeLabel}
        />
      </div>
    );
  }

  return (
    <div
      className={`relative flex h-full flex-col ${theme.app.bg} ${theme.app.text}`}
    >
      <div
        className={`flex flex-wrap items-center gap-2 px-3 py-2 ${theme.app.toolbar}`}
      >
        <button
          type="button"
          onClick={() => setCursor(startOfDay(new Date()))}
          className={`${toolbarButton} border ${subtleBorder}`}
        >
          {t('calendar.today')}
        </button>
        <button
          type="button"
          onClick={() => step(-1)}
          aria-label={t(stepLabel[0])}
          className={`${toolbarButton} inline-flex items-center justify-center`}
        >
          <ChevronLeftIcon
            className="my-0.5 h-4 w-4 rtl:rotate-180"
            aria-hidden="true"
          />
        </button>
        <button
          type="button"
          onClick={() => step(1)}
          aria-label={t(stepLabel[1])}
          className={`${toolbarButton} inline-flex items-center justify-center`}
        >
          <ChevronRightIcon
            className="my-0.5 h-4 w-4 rtl:rotate-180"
            aria-hidden="true"
          />
        </button>
        <h2
          className="flex-1 truncate text-base font-semibold"
          aria-live="polite"
        >
          {title}
        </h2>
        <div
          role="group"
          aria-label={t('calendar.views')}
          className="flex rounded border border-gray-500/30"
        >
          {VIEWS.map((v) => (
            <button
              key={v}
              type="button"
              aria-pressed={view === v}
              onClick={() => setView(v)}
              className={`px-2 py-1 text-sm ${
                view === v
                  ? theme.app.toolbar_button_active
                  : theme.app.toolbarButton
              } ${focusRing}`}
            >
              {t(`calendar.${v}`)}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => openDialog(cursor)}
          disabled={status === 'unauthorized'}
          className={`rounded bg-blue-600 px-3 py-1 text-sm text-white hover:bg-blue-700 disabled:opacity-60 ${focusRing}`}
        >
          {t('calendar.newEvent')}
        </button>
      </div>

      {status === 'loading' && (
        <p
          role="status"
          className={`px-3 py-1 text-xs ${theme.app.text_subtle}`}
        >
          {t('calendar.loading')}
        </p>
      )}
      {status === 'error' && (
        <p role="alert" className="px-3 py-1 text-xs text-red-500">
          {t('calendar.loadError')}
        </p>
      )}

      <div className="min-h-0 flex-1 overflow-auto">{body}</div>

      {draft && (
        <EventDialog
          draft={draft}
          setDraft={setDraft}
          onSave={save}
          onDelete={remove}
          onClose={closeDialog}
          busy={busy}
          error={dialogError}
        />
      )}
    </div>
  );
}

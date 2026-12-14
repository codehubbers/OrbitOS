// Local-time date helpers for the Calendar app and the taskbar clock popup
// (#87). Events are stored in UTC; everything here works in the viewer's
// local time zone, which is what the grids display.

export const startOfDay = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate());

export const endOfDay = (date) =>
  new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    23,
    59,
    59,
    999,
  );

// Calendar arithmetic, not milliseconds: stays right across DST changes.
export const addDays = (date, days) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

export const addMonths = (date, months) =>
  new Date(date.getFullYear(), date.getMonth() + months, 1);

export const isSameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export const startOfWeek = (date, weekStartsOn = 0) => {
  const day = startOfDay(date);
  const diff = (day.getDay() - weekStartsOn + 7) % 7;
  return addDays(day, -diff);
};

/**
 * The 6 weeks (42 days) shown by a month grid, starting on `weekStartsOn`,
 * as rows of 7 dates. Six rows always, so the grid never changes height.
 */
export function monthWeeks(year, month, weekStartsOn = 0) {
  const first = startOfWeek(new Date(year, month, 1), weekStartsOn);
  return Array.from({ length: 6 }, (_, week) =>
    Array.from({ length: 7 }, (_, day) => addDays(first, week * 7 + day)),
  );
}

/** Localised short weekday names starting on `weekStartsOn`. */
export function weekdayNames(locale, format = 'short', weekStartsOn = 0) {
  const fmt = new Intl.DateTimeFormat(locale, { weekday: format });
  // 2023-01-01 was a Sunday.
  return Array.from({ length: 7 }, (_, i) =>
    fmt.format(new Date(2023, 0, 1 + ((i + weekStartsOn) % 7))),
  );
}

/** Whether an event (start/end as Date or ISO string) touches `day`. */
export function eventOverlapsDay(event, day) {
  const start = new Date(event.start);
  const end = new Date(event.end);
  return start <= endOfDay(day) && end >= startOfDay(day);
}

/** Events touching `day`, all-day ones first, then by start time. */
export function eventsOnDay(events, day) {
  return events
    .filter((event) => eventOverlapsDay(event, day))
    .sort(
      (a, b) =>
        Number(Boolean(b.allDay)) - Number(Boolean(a.allDay)) ||
        new Date(a.start) - new Date(b.start),
    );
}

const pad = (n) => String(n).padStart(2, '0');

/** `YYYY-MM-DD` in local time, for <input type="date">. */
export const toDateInput = (date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** `YYYY-MM-DDTHH:mm` in local time, for <input type="datetime-local">. */
export const toDateTimeInput = (date) =>
  `${toDateInput(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;

/**
 * Parses a date or datetime-local input value as local time. (new Date on
 * a bare `YYYY-MM-DD` would read it as UTC midnight.) Returns null if empty
 * or invalid.
 */
export function fromInputValue(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?$/.exec(
    value || '',
  );
  if (!match) return null;
  const [, y, m, d, hh = '0', mm = '0'] = match;
  const date = new Date(+y, +m - 1, +d, +hh, +mm);
  return Number.isNaN(date.getTime()) ? null : date;
}

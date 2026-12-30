import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/react/24/outline';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/context/ThemeContext';
import { useI18n } from '@/context/I18nContext';
import CalendarApp from '@/system/apps/CalendarApp';
import {
  addMonths,
  isSameDay,
  monthWeeks,
  weekdayNames,
} from '@/lib/calendarDates';

const focusRing =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';
const hover = 'hover:bg-gray-500/20';
const todayCell = 'bg-blue-500 text-white font-semibold';

/**
 * Taskbar clock (#87). Hydration-safe: the time is only rendered after
 * mount. Clicking it toggles a small month popover with prev/next month,
 * today highlighted and a link that opens the Calendar app. Escape or a
 * click outside closes it.
 */
export default function TaskbarClock() {
  const { t, locale } = useI18n();
  const { theme } = useTheme();
  const { dispatch } = useApp();
  const [time, setTime] = useState(null);
  const [date, setDate] = useState(null);
  const [open, setOpen] = useState(false);
  // null (month grid) | 'year' | 'month'
  const [picker, setPicker] = useState(null);
  // First day of the month shown; set when the popover opens.
  const [viewMonth, setViewMonth] = useState(null);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const yearListRef = useRef(null);

  useEffect(() => {
    // Formats follow the in-app language (#100), not the browser locale.
    const updateTime = () => {
      const now = new Date();
      setTime(
        new Intl.DateTimeFormat(locale, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(now),
      );
      setDate(
        new Intl.DateTimeFormat(locale, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }).format(now),
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [locale]);

  const close = () => {
    setOpen(false);
    setPicker(null);
  };

  useEffect(() => {
    if (!open) return undefined;
    const onMouseDown = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        close();
      }
    };
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        buttonRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onMouseDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onMouseDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (picker !== 'year' || !yearListRef.current || !viewMonth) return;
    const selected = yearListRef.current.querySelector(
      `[data-year="${viewMonth.getFullYear()}"]`,
    );
    selected?.scrollIntoView?.({ block: 'center' });
  }, [picker, viewMonth]);

  const toggle = () => {
    if (open) {
      close();
      return;
    }
    const now = new Date();
    setViewMonth(new Date(now.getFullYear(), now.getMonth(), 1));
    setPicker(null);
    setOpen(true);
  };

  const openCalendarApp = () => {
    dispatch({ type: 'OPEN_APP', payload: CalendarApp });
    close();
  };

  const panel = `${theme?.startMenu || 'bg-slate-800/90'} ${
    theme?.text?.startMenu || 'text-white'
  } backdrop-blur-lg rounded-lg shadow-xl p-4 min-w-64`;

  const renderBody = () => {
    const now = new Date();
    const year = viewMonth.getFullYear();
    const month = viewMonth.getMonth();
    const monthTitle = new Intl.DateTimeFormat(locale, {
      month: 'long',
      year: 'numeric',
    }).format(viewMonth);

    if (picker === 'year') {
      const years = [];
      for (let y = 1960; y <= now.getFullYear() + 10; y++) years.push(y);
      return (
        <div className="h-64">
          <div className="text-center mb-3 font-medium">
            {t('taskbar.selectYear')}
          </div>
          <div ref={yearListRef} className="h-48 overflow-y-auto space-y-1">
            {years.map((y) => (
              <button
                key={y}
                type="button"
                data-year={y}
                onClick={() => {
                  setViewMonth(new Date(y, month, 1));
                  setPicker('month');
                }}
                aria-current={y === year ? 'true' : undefined}
                className={`block w-full px-3 py-2 text-center rounded ${focusRing} ${
                  y === now.getFullYear() ? todayCell : hover
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (picker === 'month') {
      const monthFmt = new Intl.DateTimeFormat(locale, { month: 'short' });
      return (
        <div className="h-64">
          <div className="text-center mb-3 font-medium">
            {t('taskbar.selectMonthYear', { year })}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setViewMonth(new Date(year, i, 1));
                  setPicker(null);
                }}
                className={`px-3 py-2 text-center rounded ${focusRing} ${
                  i === now.getMonth() && year === now.getFullYear()
                    ? todayCell
                    : hover
                }`}
              >
                {monthFmt.format(new Date(2020, i, 1))}
              </button>
            ))}
          </div>
        </div>
      );
    }

    const shortDays = weekdayNames(locale, 'short');
    const longDays = weekdayNames(locale, 'long');
    return (
      <>
        <div className="flex items-center justify-between mb-3 gap-1">
          <button
            type="button"
            onClick={() => setViewMonth(addMonths(viewMonth, -1))}
            className={`w-8 h-8 rounded flex items-center justify-center ${hover} ${focusRing}`}
            aria-label={t('calendar.previousMonth')}
          >
            <ChevronLeftIcon
              className="h-4 w-4 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
          <button
            type="button"
            onClick={() => setPicker('year')}
            className={`flex-1 font-medium rounded px-2 py-1 ${hover} ${focusRing}`}
            aria-live="polite"
          >
            {monthTitle}
          </button>
          <button
            type="button"
            onClick={() => setViewMonth(addMonths(viewMonth, 1))}
            className={`w-8 h-8 rounded flex items-center justify-center ${hover} ${focusRing}`}
            aria-label={t('calendar.nextMonth')}
          >
            <ChevronRightIcon
              className="h-4 w-4 rtl:rotate-180"
              aria-hidden="true"
            />
          </button>
        </div>
        <table className="border-separate" style={{ borderSpacing: 4 }}>
          <caption className="sr-only">{monthTitle}</caption>
          <thead>
            <tr>
              {shortDays.map((day, i) => (
                <th
                  key={day}
                  scope="col"
                  abbr={longDays[i]}
                  className="w-8 h-8 text-xs font-medium opacity-70"
                >
                  {day}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthWeeks(year, month).map((week) => (
              <tr key={week[0].toISOString()}>
                {week.map((day) => {
                  const inMonth = day.getMonth() === month;

                  const isToday = inMonth && isSameDay(day, now);
                  return (
                    <td
                      key={day.toISOString()}
                      aria-current={isToday ? 'date' : undefined}
                      className={`w-8 h-8 text-center text-sm rounded ${
                        isToday ? todayCell : inMonth ? '' : 'opacity-40'
                      }`}
                    >
                      {day.getDate()}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <button
          type="button"
          onClick={openCalendarApp}
          className={`mt-3 w-full text-sm font-medium rounded px-2 py-1.5 ${hover} ${focusRing}`}
        >
          {t('calendar.openCalendar')}
        </button>
      </>
    );
  };

  return (
    <div className="relative" ref={rootRef}>
      <motion.button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        className={`text-white text-sm font-medium hover:bg-white/10 px-2 py-1 rounded transition-colors ${focusRing}`}
        data-testid="clock"
        title={t('taskbar.calendar')}
        aria-haspopup="dialog"
        aria-expanded={open}
        whileHover={{ scale: 1.05 }}
      >
        <div className="text-end">
          <div>{time || ''}</div>
          <div className="text-xs opacity-80">{date || ''}</div>
        </div>
      </motion.button>

      {open && viewMonth && (
        <div
          role="dialog"
          aria-label={t('calendar.title')}
          data-testid="clock-calendar"
          className="absolute bottom-16 end-0 space-y-2"
        >
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={`${panel} text-center`}
          >
            <div className="text-2xl font-mono font-bold">{time || ''}</div>
            <div className="text-sm opacity-80">{date || ''}</div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className={panel}
          >
            {renderBody()}
          </motion.div>
        </div>
      )}
    </div>
  );
}

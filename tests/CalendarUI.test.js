/**
 * @fileoverview Calendar UI (#87): the taskbar clock popover, the Calendar
 * app's month grid and event dialog, and reminder scheduling.
 */
import { render, screen, fireEvent, act, within } from '@testing-library/react';
import { renderHook } from '@testing-library/react';
import TaskbarClock from '@/components/TaskbarClock';
import Calendar from '@/pages/apps/calendar';
import CalendarReminders from '@/components/CalendarReminders';
import useEventReminders, {
  REFRESH_MS,
  GRACE_MS,
  notifyEventsChanged,
  planReminders,
  reminderKey,
} from '@/hooks/useEventReminders';

const mockDispatch = jest.fn();
const mockShowNotification = jest.fn();
let mockUser = null;

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: mockShowNotification }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ state: { openApps: [] }, dispatch: mockDispatch }),
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      startMenu: 'start-menu',
      text: { startMenu: 'text-start-menu' },
      app: {
        bg: 'app-bg',
        text: 'app-text',
        input: 'app-input',
        button: 'app-button',
        toolbar: 'app-toolbar',
        toolbarButton: 'app-toolbar-button',
        toolbar_button_active: 'app-toolbar-active',
        text_subtle: 'app-subtle',
        button_subtle_hover: 'app-subtle-hover',
      },
    },
  }),
}));

// Returns the key, with {{vars}} appended so assertions can see them.
jest.mock('@/context/I18nContext', () => ({
  useI18n: () => ({
    t: (key, vars) => (vars ? `${key} ${JSON.stringify(vars)}` : key),
    locale: 'en-US',
  }),
}));

const monthTitle = (date) =>
  new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(
    date,
  );

describe('TaskbarClock popover', () => {
  beforeEach(() => mockDispatch.mockClear());

  const openPopover = () => {
    render(<TaskbarClock />);
    const clock = screen.getByTestId('clock');
    fireEvent.click(clock);
    return clock;
  };

  it('toggles a month popover from the clock button', () => {
    const clock = openPopover();

    expect(clock).toHaveAttribute('aria-expanded', 'true');
    const dialog = screen.getByRole('dialog', { name: 'calendar.title' });
    expect(within(dialog).getByRole('table')).toHaveAccessibleName(
      monthTitle(new Date()),
    );

    fireEvent.click(clock);
    expect(clock).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('highlights today and shows six weeks', () => {
    openPopover();
    const today = document.querySelector('td[aria-current="date"]');
    expect(today).toHaveTextContent(String(new Date().getDate()));
    expect(screen.getAllByRole('row')).toHaveLength(7); // header + 6 weeks
  });

  it('moves between months', () => {
    openPopover();
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);

    fireEvent.click(screen.getByRole('button', { name: 'calendar.nextMonth' }));
    expect(screen.getByRole('table')).toHaveAccessibleName(monthTitle(next));
    // Today is only highlighted in its own month.
    expect(document.querySelector('td[aria-current="date"]')).toBeNull();

    fireEvent.click(
      screen.getByRole('button', { name: 'calendar.previousMonth' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'calendar.previousMonth' }),
    );
    expect(screen.getByRole('table')).toHaveAccessibleName(monthTitle(prev));
  });

  it('does not mark today when it appears as an overflow day in an adjacent month', () => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 28, 12, 0, 0));
    try {
      openPopover();
      expect(
        document.querySelector('td[aria-current="date"]'),
      ).toHaveTextContent('28');

      fireEvent.click(
        screen.getByRole('button', { name: 'calendar.nextMonth' }),
      );
      expect(screen.getByRole('table')).toHaveAccessibleName('January 2027');
      expect(document.querySelector('td[aria-current="date"]')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('closes on Escape and returns focus to the clock', () => {
    const clock = openPopover();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(clock).toHaveFocus();
  });

  it('closes on a click outside', () => {
    openPopover();
    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('opens the Calendar app', () => {
    openPopover();
    fireEvent.click(
      screen.getByRole('button', { name: 'calendar.openCalendar' }),
    );

    expect(mockDispatch).toHaveBeenCalledWith({
      type: 'OPEN_APP',
      payload: expect.objectContaining({
        id: 'calendar',
        component: 'calendar',
      }),
    });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('Calendar app', () => {
  const now = new Date();
  const todayAt = (h) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate(), h).toISOString();
  const storedEvent = {
    _id: 'e1',
    title: 'Team sync',
    start: todayAt(10),
    end: todayAt(11),
    allDay: false,
    color: 'green',
    reminder: 10,
  };

  const nextMonthAt = (h) =>
    new Date(now.getFullYear(), now.getMonth() + 1, 15, h).toISOString();

  beforeEach(() => {
    global.fetch = jest.fn(async (url, options = {}) => ({
      ok: true,
      status: options.method === 'POST' ? 201 : 200,
      json: async () =>
        options.method ? { event: storedEvent } : { events: [storedEvent] },
    }));
  });

  afterEach(() => {
    delete global.fetch;
  });

  const renderCalendar = async () => {
    render(<Calendar />);
    await screen.findByText('Team sync', { exact: false });
  };

  it('renders the month as a labelled grid with today marked', async () => {
    await renderCalendar();

    const grid = screen.getByRole('grid', { name: monthTitle(now) });
    expect(within(grid).getAllByRole('row')).toHaveLength(7);
    expect(within(grid).getAllByRole('columnheader')).toHaveLength(7);
    expect(within(grid).getAllByRole('gridcell')).toHaveLength(42);

    const today = grid.querySelector('[role="gridcell"][aria-current="date"]');
    expect(today).toHaveAttribute('aria-selected', 'true');
    expect(today).toHaveAttribute('tabindex', '0');
    expect(within(today).getByText('Team sync', { exact: false })).toBeTruthy();

    const url = global.fetch.mock.calls[0][0];
    expect(url).toMatch(/^\/api\/events\?from=.+&to=.+/);
  });

  it('moves the selected day with the arrow keys', async () => {
    await renderCalendar();
    const grid = screen.getByRole('grid');
    const selectedLabel = () =>
      grid.querySelector('[aria-selected="true"]').getAttribute('data-date');
    const before = selectedLabel();

    fireEvent.keyDown(grid.querySelector('[aria-selected="true"]'), {
      key: 'ArrowDown',
    });
    const after = selectedLabel();
    expect(new Date(after) - new Date(before)).toBeGreaterThanOrEqual(
      6.9 * 24 * 3600 * 1000,
    );
    expect(grid.querySelector('[aria-selected="true"]')).toHaveFocus();
  });

  it('switches to week and day views', async () => {
    await renderCalendar();
    fireEvent.click(screen.getByRole('button', { name: 'calendar.week' }));
    expect(
      screen.getByRole('button', { name: 'calendar.week' }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('grid')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'calendar.day' }));
    expect(await screen.findByText('Team sync', { exact: false })).toBeTruthy();
  });

  it('creates an event from the dialog', async () => {
    await renderCalendar();
    fireEvent.click(screen.getByRole('button', { name: 'calendar.newEvent' }));

    const dialog = screen.getByRole('dialog', { name: 'calendar.newEvent' });
    const title = within(dialog).getByLabelText('calendar.eventTitle');
    expect(title).toHaveFocus();

    // Saving without a title shows an error instead of calling the API.
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'calendar.save' }),
    );
    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'calendar.titleRequired',
    );

    fireEvent.change(title, { target: { value: 'Lunch' } });
    fireEvent.click(within(dialog).getByLabelText('calendar.colors.red'));
    fireEvent.change(within(dialog).getByLabelText('calendar.reminder'), {
      target: { value: '30' },
    });
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'calendar.save' }),
      );
    });

    const [url, options] = global.fetch.mock.calls.find(
      ([, o]) => o?.method === 'POST',
    );
    expect(url).toBe('/api/events');
    const body = JSON.parse(options.body);
    expect(body).toMatchObject({
      title: 'Lunch',
      color: 'red',
      reminder: 30,
      allDay: false,
    });
    expect(new Date(body.end) - new Date(body.start)).toBe(60 * 60 * 1000);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('edits and deletes an existing event', async () => {
    await renderCalendar();
    fireEvent.click(screen.getByRole('button', { name: /Team sync/ }));

    const dialog = screen.getByRole('dialog', { name: 'calendar.editEvent' });
    expect(within(dialog).getByLabelText('calendar.eventTitle')).toHaveValue(
      'Team sync',
    );
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'calendar.delete' }),
    );
    await act(async () => {
      fireEvent.click(
        within(dialog).getByRole('button', { name: 'calendar.delete' }),
      );
    });

    expect(global.fetch).toHaveBeenCalledWith('/api/events/e1', {
      method: 'DELETE',
      credentials: 'include',
    });
  });

  it('closes the dialog on Escape', async () => {
    await renderCalendar();
    fireEvent.click(screen.getByRole('button', { name: 'calendar.newEvent' }));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('asks to sign in on 401', async () => {
    global.fetch = jest.fn(async () => ({ ok: false, status: 401 }));
    render(<Calendar />);
    expect(await screen.findByText('calendar.signInRequired')).toBeTruthy();
  });

  it('ignores a slow response for a range the user already left', async () => {
    const slow = [];
    global.fetch = jest.fn((url) => {
      // The first (current month) request hangs until we release it.
      if (global.fetch.mock.calls.length === 1) {
        return new Promise((resolve) => slow.push(resolve));
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({
          events: [
            {
              ...storedEvent,
              _id: 'n1',
              title: 'Next month',
              start: nextMonthAt(10),
              end: nextMonthAt(11),
            },
          ],
        }),
      });
    });
    render(<Calendar />);
    fireEvent.click(screen.getByRole('button', { name: 'calendar.nextMonth' }));
    await screen.findByText('Next month', { exact: false });

    await act(async () => {
      slow[0]({
        ok: true,
        status: 200,
        json: async () => ({ events: [storedEvent] }),
      });
    });
    expect(screen.queryByText('Team sync', { exact: false })).toBeNull();
    expect(screen.getByText('Next month', { exact: false })).toBeTruthy();
  });
});

describe('reminders', () => {
  const MIN = 60 * 1000;
  const now = Date.parse('2026-12-04T12:00:00Z');
  const event = (id, startsInMin, reminder) => ({
    _id: id,
    title: id,
    start: new Date(now + startsInMin * MIN).toISOString(),
    reminder,
  });

  it('plans reminders that come due soon and skips the rest', () => {
    const plan = planReminders(
      [
        event('soon', 15, 10), // due in 5 min
        event('none', 15, null),
        event('far', 600, 10), // due in 9h50: next refresh will pick it up
        event('missed', 0, 30), // due 30 min ago
        event('grace', 9, 10), // due 1 min ago: still fires
      ],
      now,
    );
    expect(plan.map((p) => [p.event._id, p.delay])).toEqual([
      ['soon', 5 * MIN],
      ['grace', 0],
    ]);
  });

  it('never plans a reminder twice', () => {
    const soon = event('soon', 15, 10);
    expect(planReminders([soon], now, new Set([reminderKey(soon)]))).toEqual(
      [],
    );
    expect(GRACE_MS).toBeGreaterThan(0);
  });

  it('fires one notification per reminder and clears timers on unmount', async () => {
    jest.useFakeTimers({ now });
    const events = [
      event('standup', 3, 1), // due in 2 min
      event('review', 5, 1), // due in 4 min: still pending at unmount
    ];
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ events }),
    }));
    const notify = jest.fn();
    const t = (key, vars) => `${key}:${vars.title}`;

    const { unmount } = renderHook(() =>
      useEventReminders({ userId: 'u1', notify, t, locale: 'en-US' }),
    );
    await act(async () => {});
    // A change elsewhere re-fetches; it must not double-schedule.
    await act(async () => notifyEventsChanged());

    await act(async () => {
      jest.advanceTimersByTime(2 * MIN + 10);
    });
    expect(notify).toHaveBeenCalledTimes(1);
    expect(notify).toHaveBeenCalledWith('calendar.reminderSoon:standup');

    await act(async () => notifyEventsChanged());
    await act(async () => {
      jest.advanceTimersByTime(MIN);
    });
    expect(notify).toHaveBeenCalledTimes(1);

    // Count behaviourally rather than with jest.getTimerCount(): CI can have
    // an unrelated timer pending, which made a global count flaky.
    unmount();
    const fetches = global.fetch.mock.calls.length;
    await act(async () => {
      jest.advanceTimersByTime(REFRESH_MS * 2);
    });
    expect(notify).toHaveBeenCalledTimes(1); // 'review' never fires
    expect(global.fetch).toHaveBeenCalledTimes(fetches); // interval cleared
    jest.useRealTimers();
    delete global.fetch;
  });

  it("drops the previous account's reminders on a direct account switch", async () => {
    jest.useFakeTimers({ now });
    const byUser = {
      u1: [event('u1-standup', 3, 1)], // due in 2 min
      u2: [],
    };
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ events: byUser[mockUser.id] }),
    }));
    mockShowNotification.mockClear();

    mockUser = { id: 'u1' };
    const { rerender, unmount } = render(<CalendarReminders />);
    await act(async () => {});

    // Sign out and straight back in as someone else, no reload.
    mockUser = { id: 'u2' };
    rerender(<CalendarReminders />);
    await act(async () => {});
    await act(async () => {
      jest.advanceTimersByTime(3 * MIN);
    });
    expect(mockShowNotification).not.toHaveBeenCalled();

    unmount();
    mockUser = null;
    jest.useRealTimers();
    delete global.fetch;
  });

  it('does nothing while signed out', () => {
    global.fetch = jest.fn();
    renderHook(() =>
      useEventReminders({ userId: null, notify: jest.fn(), t: (k) => k }),
    );
    expect(global.fetch).not.toHaveBeenCalled();
    delete global.fetch;
  });
});

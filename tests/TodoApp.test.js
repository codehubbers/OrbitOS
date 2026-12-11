// The To-Do app (#92) against a stubbed /api/tasks.
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import TodoApp from '@/pages/apps/todo';
import TaskReminders from '@/components/TaskReminders';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        bg: 'bg-white',
        text: 'text-black',
        text_subtle: 'text-gray-500',
        input: 'border',
        button: 'bg-gray-100',
        toolbar: 'bg-gray-50',
        toolbarButton: 'hover:bg-gray-200',
        toolbar_button_active: 'bg-blue-200',
        button_subtle_hover: 'hover:bg-gray-200',
      },
    },
  }),
}));

jest.mock('@/context/I18nContext', () => {
  const { translate } = jest.requireActual('@/lib/i18n');
  const en = jest.requireActual('@/locales/en.json');
  const t = (key, vars) => translate(en, en, key, vars);
  return { useI18n: () => ({ t, locale: 'en' }) };
});

const mockShowNotification = jest.fn();
jest.mock('@/system/services/NotificationRegistry', () => ({
  useNotification: () => ({ showNotification: mockShowNotification }),
}));
let mockUser;
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser }),
}));

const id = (n) => n.toString(16).padStart(24, '0');
const A = id(1);
const B = id(2);
const DONE = id(3);
const W1 = id(4);
const WORK = id(100);

const today = new Date();
const yesterday = new Date(
  today.getFullYear(),
  today.getMonth(),
  today.getDate() - 1,
);

const task = (_id, title, fields = {}) => ({
  _id,
  title,
  notes: '',
  done: false,
  listId: null,
  dueDate: null,
  allDay: true,
  reminder: null,
  priority: 0,
  order: 0,
  ...fields,
});

const json = (status, body) =>
  Promise.resolve({
    ok: status < 400,
    status,
    json: () => Promise.resolve(body),
  });

let serverTasks;
let serverLists;
let overrides;

beforeEach(() => {
  serverTasks = [
    task(A, 'Buy milk', { order: 0 }),
    task(B, 'Call mum', { order: 1, priority: 3 }),
    task(DONE, 'Old chore', { order: 2, done: true }),
    task(W1, 'Send report', {
      listId: WORK,
      dueDate: yesterday.toISOString(),
    }),
  ];
  serverLists = [{ _id: WORK, name: 'Work' }];
  overrides = {};
  mockUser = { id: 'me' };
  mockShowNotification.mockReset();
  global.fetch = jest.fn((url, options = {}) => {
    const method = options.method || 'GET';
    const body = options.body ? JSON.parse(options.body) : undefined;
    const override = overrides[`${method} ${url}`];
    if (override) return override(body);
    if (method === 'GET' && url === '/api/tasks') {
      return json(200, { tasks: serverTasks });
    }
    if (method === 'GET' && url === '/api/tasks/lists') {
      return json(200, { lists: serverLists });
    }
    if (method === 'POST' && url === '/api/tasks') {
      return json(201, { task: task(id(50), body.title, body) });
    }
    if (method === 'POST' && url === '/api/tasks/lists') {
      return json(201, { list: { _id: id(101), name: body.name } });
    }
    const taskMatch = /^\/api\/tasks\/([0-9a-f]{24})$/.exec(url);
    if (method === 'PUT' && taskMatch) {
      const current = serverTasks.find((t) => t._id === taskMatch[1]);
      return json(200, { task: { ...current, ...body } });
    }
    if (method === 'PUT' && url === '/api/tasks/order') return json(200, body);
    if (method === 'DELETE') return json(200, {});
    throw new Error(`Unexpected ${method} ${url}`);
  });
});

afterEach(() => {
  delete global.fetch;
});

const callsTo = (method, url) =>
  global.fetch.mock.calls
    .filter(([u, o = {}]) => u === url && (o.method || 'GET') === method)
    .map(([, o]) => (o.body ? JSON.parse(o.body) : undefined));

async function renderApp() {
  render(<TodoApp />);
  await screen.findByRole('heading', { name: 'Inbox' });
}

const sidebar = () => screen.getByRole('navigation', { name: 'To-Do lists' });
const openTitles = () =>
  within(screen.getByRole('region', { name: /./ }))
    .queryAllByRole('checkbox')
    .filter((box) => !box.checked)
    .map((box) => box.getAttribute('aria-label'));

it('shows the Inbox in order, with done tasks tucked away', async () => {
  await renderApp();

  expect(openTitles()).toEqual([
    'Mark “Buy milk” as done',
    'Mark “Call mum” as done',
  ]);
  expect(screen.getByText('Completed (1)')).toBeInTheDocument();
  expect(screen.getByText('High')).toHaveClass('sr-only');
  expect(
    within(sidebar()).getByRole('button', { name: /Inbox/ }),
  ).toHaveAttribute('aria-current', 'page');
});

it('gathers overdue tasks from every list in Today', async () => {
  await renderApp();
  fireEvent.click(within(sidebar()).getByRole('button', { name: /Today/ }));

  expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument();
  const row = screen.getByText('Send report').closest('button');
  expect(within(row).getByText('Work')).toBeInTheDocument();
  expect(within(row).getByText(/Overdue/)).toBeInTheDocument();
});

it('adds a task at once and saves it', async () => {
  await renderApp();
  fireEvent.change(screen.getByLabelText('Add a task'), {
    target: { value: '  Water plants ' },
  });
  fireEvent.submit(screen.getByLabelText('Add a task').closest('form'));

  expect(screen.getByText('Water plants')).toBeInTheDocument();
  expect(callsTo('POST', '/api/tasks')).toEqual([
    { title: 'Water plants', listId: null },
  ]);
  await waitFor(() =>
    expect(
      screen.getByRole('checkbox', { name: 'Mark “Water plants” as done' }),
    ).toBeEnabled(),
  );
});

it('gives the title back when a task cannot be added', async () => {
  await renderApp();
  overrides['POST /api/tasks'] = () => json(500, { error: 'boom' });
  const input = screen.getByLabelText('Add a task');
  fireEvent.change(input, { target: { value: 'Water plants' } });
  await act(async () => {
    fireEvent.submit(input.closest('form'));
  });

  expect(input).toHaveValue('Water plants');
  expect(screen.queryByText('Water plants')).not.toBeInTheDocument();
  expect(screen.getByRole('alert')).toHaveTextContent(
    "Couldn't save that change, so it was undone.",
  );
});

it('keeps tasks of a deleted list in the Inbox, outside its order', async () => {
  serverTasks.push(task(id(9), 'Stray', { listId: id(999), order: 0 }));
  await renderApp();

  expect(screen.getByText('Stray')).toBeInTheDocument();
  expect(
    screen.queryByRole('button', { name: 'Move “Stray”' }),
  ).not.toBeInTheDocument();
  await act(async () => {
    fireEvent.keyDown(screen.getByRole('button', { name: /^Call mum/ }), {
      key: 'ArrowUp',
      altKey: true,
    });
  });
  expect(callsTo('PUT', '/api/tasks/order')).toEqual([
    { listId: null, ids: [B, A, DONE] },
  ]);
});

it('makes a task added in Today due today', async () => {
  await renderApp();
  fireEvent.click(within(sidebar()).getByRole('button', { name: /Today/ }));
  fireEvent.change(screen.getByLabelText('Add a task'), {
    target: { value: 'Pay rent' },
  });
  fireEvent.submit(screen.getByLabelText('Add a task').closest('form'));

  const [body] = callsTo('POST', '/api/tasks');
  expect(body).toMatchObject({ title: 'Pay rent', listId: null, allDay: true });
  expect(new Date(body.dueDate)).toEqual(
    new Date(today.getFullYear(), today.getMonth(), today.getDate()),
  );
  await screen.findByRole('checkbox', { name: 'Mark “Pay rent” as done' });
});

it('ticks a task off, and undoes it when saving fails', async () => {
  await renderApp();
  overrides[`PUT /api/tasks/${A}`] = () => json(500, { error: 'boom' });

  const box = screen.getByRole('checkbox', { name: 'Mark “Buy milk” as done' });
  await act(async () => {
    fireEvent.click(box);
  });

  expect(callsTo('PUT', `/api/tasks/${A}`)).toEqual([{ done: true }]);
  expect(
    await screen.findByText("Couldn't save that change, so it was undone."),
  ).toBeInTheDocument();
  expect(
    screen.getByRole('checkbox', { name: 'Mark “Buy milk” as done' }),
  ).not.toBeChecked();

  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('moves a task with Alt+Up and saves the whole list order', async () => {
  await renderApp();
  const callMum = screen.getByRole('button', { name: /^Call mum/ });

  await act(async () => {
    fireEvent.keyDown(callMum, { key: 'ArrowUp', altKey: true });
  });

  expect(callsTo('PUT', '/api/tasks/order')).toEqual([
    { listId: null, ids: [B, A, DONE] },
  ]);
  expect(openTitles()).toEqual([
    'Mark “Call mum” as done',
    'Mark “Buy milk” as done',
  ]);
});

it('does not move the first task further up', async () => {
  await renderApp();
  fireEvent.keyDown(screen.getByRole('button', { name: /^Buy milk/ }), {
    key: 'ArrowUp',
    altKey: true,
  });
  expect(callsTo('PUT', '/api/tasks/order')).toEqual([]);
});

it('edits a task in its details', async () => {
  await renderApp();
  fireEvent.click(screen.getByRole('button', { name: /^Buy milk/ }));
  const details = screen.getByRole('group', { name: 'Task details' });

  const title = within(details).getByLabelText('Title');
  fireEvent.change(title, { target: { value: 'Buy oat milk' } });
  await act(async () => {
    fireEvent.blur(title);
  });
  await act(async () => {
    fireEvent.change(within(details).getByLabelText('Priority'), {
      target: { value: '2' },
    });
  });
  // No due date yet, so no reminder either.
  expect(within(details).getByLabelText('Reminder')).toBeDisabled();
  await act(async () => {
    fireEvent.change(within(details).getByLabelText('Due date'), {
      target: { value: '2026-12-24' },
    });
  });

  expect(callsTo('PUT', `/api/tasks/${A}`)).toEqual([
    { title: 'Buy oat milk' },
    { priority: 2 },
    { dueDate: new Date(2026, 11, 24).toISOString(), allDay: true },
  ]);
  expect(within(details).getByLabelText('Reminder')).toBeEnabled();
});

it('edits notes, time, reminder and list, and clears the due date', async () => {
  serverTasks[0] = task(A, 'Buy milk', {
    dueDate: new Date(2026, 11, 24).toISOString(),
  });
  await renderApp();
  fireEvent.click(screen.getByRole('button', { name: /^Buy milk/ }));
  const details = screen.getByRole('group', { name: 'Task details' });
  const field = (label) => within(details).getByLabelText(label);
  const change = (label, value) =>
    act(async () => {
      fireEvent.change(field(label), { target: { value } });
    });

  // Escape gives the saved title back; nothing is sent.
  fireEvent.change(field('Title'), { target: { value: 'Typo' } });
  fireEvent.keyDown(field('Title'), { key: 'Escape' });
  expect(field('Title')).toHaveValue('Buy milk');

  fireEvent.change(field('Notes'), { target: { value: 'Two litres' } });
  await act(async () => {
    fireEvent.blur(field('Notes'));
  });
  await change('Time', '18:30');
  await change('Reminder', '15');
  await act(async () => {
    fireEvent.click(
      within(details).getByRole('button', { name: 'Clear due date' }),
    );
  });
  await change('List', WORK);

  expect(callsTo('PUT', `/api/tasks/${A}`)).toEqual([
    { notes: 'Two litres' },
    { dueDate: new Date(2026, 11, 24, 18, 30).toISOString(), allDay: false },
    { reminder: 15 },
    // Without a due date the reminder goes too.
    { dueDate: null, allDay: true, reminder: null },
    { listId: WORK },
  ]);
  // It now lives in Work, so it leaves the Inbox.
  expect(screen.queryByText('Buy milk')).not.toBeInTheDocument();
});

it('offers whole-day reminders for an all-day task', async () => {
  serverTasks[0] = task(A, 'Buy milk', {
    dueDate: new Date(2026, 11, 24).toISOString(),
  });
  await renderApp();
  fireEvent.click(screen.getByRole('button', { name: /^Buy milk/ }));

  const reminder = screen.getByLabelText('Reminder');
  expect(
    within(reminder)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['No reminder', 'On the day, 09:00 AM', '1 day before']);
});

it('deletes a task from its details', async () => {
  await renderApp();
  fireEvent.click(screen.getByRole('button', { name: /^Buy milk/ }));
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Delete task' }));
  });
  expect(callsTo('DELETE', `/api/tasks/${A}`)).toHaveLength(1);
  expect(screen.queryByText('Buy milk')).not.toBeInTheDocument();
});

describe('lists', () => {
  it('creates a list and opens it', async () => {
    await renderApp();
    const input = within(sidebar()).getByLabelText('New list');
    fireEvent.change(input, { target: { value: 'Home' } });
    await act(async () => {
      fireEvent.submit(input.closest('form'));
    });

    expect(callsTo('POST', '/api/tasks/lists')).toEqual([{ name: 'Home' }]);
    expect(
      await screen.findByRole('heading', { name: 'Home' }),
    ).toBeInTheDocument();
    expect(screen.getByText('No tasks in this list yet.')).toBeInTheDocument();
  });

  it('adds tasks to the open list', async () => {
    await renderApp();
    fireEvent.click(within(sidebar()).getByRole('button', { name: /Work/ }));
    fireEvent.change(screen.getByLabelText('Add a task'), {
      target: { value: 'Book flights' },
    });
    fireEvent.submit(screen.getByLabelText('Add a task').closest('form'));
    expect(callsTo('POST', '/api/tasks')).toEqual([
      { title: 'Book flights', listId: WORK },
    ]);
    await screen.findByRole('checkbox', {
      name: 'Mark “Book flights” as done',
    });
  });

  it('renames a list', async () => {
    await renderApp();
    fireEvent.click(within(sidebar()).getByRole('button', { name: /Work/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Rename' }));
    const input = screen.getByLabelText('Rename');
    fireEvent.change(input, { target: { value: 'Job' } });
    overrides[`PUT /api/tasks/lists/${WORK}`] = (body) =>
      json(200, { list: { _id: WORK, ...body } });
    await act(async () => {
      fireEvent.submit(input.closest('form'));
    });

    expect(screen.getByRole('heading', { name: 'Job' })).toBeInTheDocument();
    expect(callsTo('PUT', `/api/tasks/lists/${WORK}`)).toEqual([
      { name: 'Job' },
    ]);
  });

  it('keeps the view labelled while renaming, and returns focus after', async () => {
    await renderApp();
    fireEvent.click(within(sidebar()).getByRole('button', { name: /Work/ }));
    const rename = screen.getByRole('button', { name: 'Rename' });
    fireEvent.click(rename);

    expect(screen.getByRole('region', { name: 'Work' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByLabelText('Rename'), { key: 'Escape' });
    expect(screen.getByRole('button', { name: 'Rename' })).toHaveFocus();
    expect(callsTo('PUT', `/api/tasks/lists/${WORK}`)).toEqual([]);
  });

  it('asks before deleting a list, then goes back to the Inbox', async () => {
    await renderApp();
    fireEvent.click(within(sidebar()).getByRole('button', { name: /Work/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete list' }));

    const prompt = screen.getByRole('alertdialog');
    expect(prompt).toHaveTextContent(
      'Delete “Work”? Its tasks will be deleted too.',
    );
    fireEvent.click(within(prompt).getByRole('button', { name: 'Cancel' }));
    expect(callsTo('DELETE', `/api/tasks/lists/${WORK}`)).toEqual([]);

    fireEvent.click(screen.getByRole('button', { name: 'Delete list' }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    });
    expect(callsTo('DELETE', `/api/tasks/lists/${WORK}`)).toHaveLength(1);
    expect(screen.getByRole('heading', { name: 'Inbox' })).toBeInTheDocument();
    expect(
      within(sidebar()).queryByRole('button', { name: /Work/ }),
    ).not.toBeInTheDocument();
  });
});

describe('loading', () => {
  it('asks to sign in when the session is gone', async () => {
    overrides['GET /api/tasks'] = () => json(401, { error: 'Not signed in' });
    render(<TodoApp />);
    expect(
      await screen.findByText('Sign in to see your tasks.'),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('offers to try again after a server error', async () => {
    let failing = true;
    overrides['GET /api/tasks'] = () =>
      failing
        ? json(500, { error: 'boom' })
        : json(200, { tasks: serverTasks });
    render(<TodoApp />);
    expect(
      await screen.findByText("Couldn't load your tasks (error 500)."),
    ).toBeInTheDocument();

    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(
      await screen.findByRole('heading', { name: 'Inbox' }),
    ).toBeInTheDocument();
  });
});

it('shows reminders from the desktop as long-lived notifications', async () => {
  const soon = new Date(Date.now() + 1000);
  serverTasks = [
    task(A, 'Stand-up', {
      dueDate: soon.toISOString(),
      allDay: false,
      reminder: 0,
    }),
  ];
  jest.useFakeTimers();
  try {
    render(<TaskReminders />);
    await act(async () => {});
    await act(async () => {
      jest.advanceTimersByTime(1500);
    });
    expect(mockShowNotification).toHaveBeenCalledWith(
      'Task due now: Stand-up',
      'info',
      15000,
      { appId: 'todo' },
    );
  } finally {
    jest.useRealTimers();
  }
});

it("drops the previous account's reminders on a direct account switch", async () => {
  const MINUTE = 60 * 1000;
  const soon = new Date(Date.now() + MINUTE);
  const tasksByUser = {
    u1: [
      task(A, 'Stand-up', {
        dueDate: soon.toISOString(),
        allDay: false,
        reminder: 0,
      }),
    ],
    u2: [],
  };
  overrides['GET /api/tasks'] = () =>
    json(200, { tasks: tasksByUser[mockUser.id] });
  jest.useFakeTimers();
  try {
    mockUser = { id: 'u1' };
    const { rerender } = render(<TaskReminders />);
    await act(async () => {});

    // Sign out and straight back in as someone else, without a reload.
    mockUser = { id: 'u2' };
    rerender(<TaskReminders />);
    await act(async () => {});
    await act(async () => {
      jest.advanceTimersByTime(2 * MINUTE);
    });

    expect(mockShowNotification).not.toHaveBeenCalled();
    // The new account's reminders were loaded in their place.
    expect(callsTo('GET', '/api/tasks')).toHaveLength(2);
  } finally {
    jest.useRealTimers();
  }
});

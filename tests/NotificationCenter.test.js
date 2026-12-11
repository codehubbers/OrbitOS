import { fireEvent, render, screen, within } from '@testing-library/react';
import NotificationCenter from '@/components/NotificationCenter';
import {
  NotificationProvider,
  useNotification,
} from '@/system/services/NotificationRegistry';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: { startMenu: '', text: { startMenu: '' } } }),
}));

let mockLocale = 'en';

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = require('@/lib/i18n');
    return {
      locale: mockLocale,
      t: (key, vars) =>
        translate(messagesFor(mockLocale), messagesFor('en'), key, vars),
    };
  },
}));

function Fixture() {
  const { showNotification } = useNotification();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          showNotification('Saved successfully', 'info', 5000, {
            appId: 'Notes',
          })
        }
      >
        Send
      </button>
      <NotificationCenter />
    </>
  );
}

beforeEach(() => {
  mockLocale = 'en';
  window.localStorage.clear();
});
afterEach(() => window.localStorage.clear());

test('groups history and updates unread count when read or dismissed', () => {
  render(
    <NotificationProvider accountId="alice">
      <Fixture />
    </NotificationProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  const bell = screen.getByRole('button', {
    name: 'Notifications (1 unread)',
  });
  fireEvent.click(bell);
  const panel = screen.getByRole('region', { name: 'Notification Center' });
  expect(within(panel).getByText('Notes')).toBeInTheDocument();
  expect(within(panel).getByText('Saved successfully')).toBeInTheDocument();
  fireEvent.click(within(panel).getByRole('button', { name: 'Mark read' }));
  expect(bell).toHaveAccessibleName('Notifications (0 unread)');
  fireEvent.click(within(panel).getByRole('button', { name: 'Dismiss' }));
  expect(within(panel).getByText('No notifications')).toBeInTheDocument();
  expect(within(panel).getByRole('heading', { level: 2 })).toHaveFocus();
});

test('Do Not Disturb records history without displaying a toast', () => {
  render(
    <NotificationProvider accountId="alice">
      <Fixture />
    </NotificationProvider>,
  );
  const bell = screen.getByRole('button', {
    name: 'Notifications (0 unread)',
  });
  fireEvent.click(bell);
  fireEvent.click(screen.getByRole('checkbox', { name: 'Do Not Disturb' }));
  fireEvent.keyDown(screen.getByRole('heading', { level: 2 }), {
    key: 'Escape',
  });
  expect(bell).toHaveFocus();
  fireEvent.click(screen.getByRole('button', { name: 'Send' }));
  expect(screen.queryByText('Saved successfully')).not.toBeInTheDocument();
  expect(bell).toHaveAccessibleName('Notifications (1 unread)');
  fireEvent.click(bell);
  expect(screen.getByText('Saved successfully')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }));
  expect(bell).toHaveAccessibleName('Notifications (0 unread)');
  expect(screen.getByText('No notifications')).toBeInTheDocument();
});

test('localizes accessible controls and empty state', () => {
  mockLocale = 'de';
  render(
    <NotificationProvider accountId="alice">
      <Fixture />
    </NotificationProvider>,
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Benachrichtigungen (0 ungelesen)' }),
  );
  expect(
    screen.getByRole('region', { name: 'Benachrichtigungscenter' }),
  ).toBeInTheDocument();
  expect(screen.getByText('Keine Benachrichtigungen')).toBeInTheDocument();
  expect(
    screen.getByRole('checkbox', { name: 'Nicht stören' }),
  ).toBeInTheDocument();
});

test('Escape outside the panel does not steal application focus', () => {
  render(
    <NotificationProvider accountId="alice">
      <Fixture />
    </NotificationProvider>,
  );
  fireEvent.click(
    screen.getByRole('button', { name: 'Notifications (0 unread)' }),
  );
  const send = screen.getByRole('button', { name: 'Send' });
  send.focus();
  fireEvent.keyDown(send, { key: 'Escape' });
  expect(send).toHaveFocus();
  expect(
    screen.getByRole('region', { name: 'Notification Center' }),
  ).toBeInTheDocument();
});

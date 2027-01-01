import { act, renderHook } from '@testing-library/react';
import useEventReminders, {
  notifyEventsChanged,
} from '@/hooks/useEventReminders';

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("doesn't bring back a deleted event when an older reply arrives last", async () => {
  const replies = [];
  global.fetch = jest.fn(() => new Promise((resolve) => replies.push(resolve)));
  const answer = (index, events) =>
    act(async () =>
      replies[index]({ ok: true, json: async () => ({ events }) }),
    );
  const event = {
    _id: 'e1',
    title: 'Standup',
    start: new Date(Date.now() + 60 * 1000).toISOString(),
    reminder: 0,
  };
  const notify = jest.fn();
  renderHook(() =>
    useEventReminders({ userId: 'u', notify, t: (key) => key, locale: 'en' }),
  );
  act(() => notifyEventsChanged()); // the event was just deleted

  await answer(1, []);
  await answer(0, [event]);
  act(() => jest.advanceTimersByTime(2 * 60 * 1000));
  expect(notify).not.toHaveBeenCalled();
});

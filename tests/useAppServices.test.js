// useAppServices (#203): Desktop gives each open app one set of services
// for as long as its window is open, instead of new ones on every render.
import { renderHook } from '@testing-library/react';
import useAppServices from '@/hooks/useAppServices';

const notes = { id: 'notes', name: 'Notes' };
const calculator = { id: 'calculator', name: 'Calculator' };

const setup = (openApps) => {
  const create = jest.fn((app) =>
    app.id === 'notes' ? { appId: app.id } : null,
  );
  const hook = renderHook(
    ({ apps }) => ({ get: useAppServices(apps, create) }),
    { initialProps: { apps: openApps } },
  );
  return { create, hook };
};

it('returns the same services for an app across renders', () => {
  const { create, hook } = setup([notes]);
  const first = hook.result.current.get(notes);

  hook.rerender({ apps: [notes] });
  hook.rerender({ apps: [notes, calculator] });

  expect(hook.result.current.get(notes)).toBe(first);
  expect(create).toHaveBeenCalledTimes(1);
});

it('remembers apps without services too', () => {
  const { create, hook } = setup([calculator]);

  hook.result.current.get(calculator);
  hook.rerender({ apps: [calculator] });

  expect(hook.result.current.get(calculator)).toBeNull();
  expect(create).toHaveBeenCalledTimes(1);
});

it('starts fresh when a closed app is opened again', () => {
  const { hook } = setup([notes]);
  const first = hook.result.current.get(notes);

  hook.rerender({ apps: [] });
  hook.rerender({ apps: [notes] });

  const reopened = hook.result.current.get(notes);
  expect(reopened).not.toBe(first);
  expect(reopened).toEqual({ appId: 'notes' });
});

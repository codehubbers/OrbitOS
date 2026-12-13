import windowsProvider from '@/system/launcher/providers/windows';
import { rankResults } from '@/system/launcher/search';

const calculator = { id: 'calculator', name: 'Calculator' };
const notes = { id: 'notes', name: 'Notes', isMinimized: true };
const openApps = [calculator, notes];

describe('window launcher provider', () => {
  test('distinguishes open and minimized windows', () => {
    expect(windowsProvider.search('', { openApps })).toEqual([
      expect.objectContaining({
        id: 'calculator',
        subtitle: 'launcher.kinds.openWindow',
      }),
      expect.objectContaining({
        id: 'notes',
        subtitle: 'launcher.kinds.minimizedWindow',
      }),
    ]);
  });

  test('ranks matching existing windows ahead of app launch results', () => {
    const items = windowsProvider.search('calc', { openApps });
    const results = rankResults(
      [
        { provider: windowsProvider, items },
        {
          provider: { id: 'apps', weight: 30 },
          items: [{ id: 'calculator', title: 'Calculator' }],
        },
      ],
      'calc',
    );
    expect(results.map((item) => item.key)).toEqual([
      'windows:calculator',
      'apps:calculator',
    ]);
  });

  test.each(openApps)(
    'focuses or restores $name without opening another app',
    (app) => {
      const dispatch = jest.fn();
      const item = windowsProvider.restore({ id: app.id }, { openApps });
      item.run({ dispatch, openApps });
      expect(dispatch).toHaveBeenCalledTimes(1);
      expect(dispatch).toHaveBeenCalledWith({
        type: 'RESTORE_APP',
        payload: { appId: app.id },
      });
    },
  );

  test('ignores closed windows and stale recent actions', () => {
    const dispatch = jest.fn();
    const item = windowsProvider.restore({ id: notes.id }, { openApps });
    item.run({ dispatch, openApps: [calculator] });
    expect(dispatch).not.toHaveBeenCalled();
    expect(
      windowsProvider.restore({ id: notes.id }, { openApps: [calculator] }),
    ).toBeNull();
    expect(windowsProvider.search('', {})).toEqual([]);
  });

  test('excludes grouped child windows', () => {
    const grouped = { ...notes, groupId: 'group-1' };
    expect(windowsProvider.search('', { openApps: [grouped] })).toEqual([]);
    expect(
      windowsProvider.restore({ id: notes.id }, { openApps: [grouped] }),
    ).toBeNull();
  });
});

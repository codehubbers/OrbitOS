/**
 * @fileoverview Unit tests for TabManagerService (#105)
 *
 * Covers building the Tab Manager app for a window group, the actions it
 * returns on close, and the id helpers.
 */

import tabManagerService from '../src/system/services/TabManagerService';

const makeGroup = (overrides = {}) => ({
  id: 'group-1',
  name: 'My Group',
  tabGroupId: 'tabs-1',
  windows: ['notes', 'browser'],
  position: { x: 120, y: 80 },
  size: { width: 640, height: 480 },
  ...overrides,
});

describe('createTabManagerApp', () => {
  it('builds the Tab Manager app from the group', () => {
    const group = makeGroup();

    expect(tabManagerService.createTabManagerApp(group)).toEqual({
      id: 'tab-manager-group-1',
      name: 'My Group',
      icon: '📋',
      component: 'tab-manager',
      groupId: 'group-1',
      position: { x: 120, y: 80 },
      size: { width: 640, height: 480 },
    });
  });

  it('creates an app that isTabManager recognises', () => {
    const app = tabManagerService.createTabManagerApp(makeGroup());

    expect(tabManagerService.isTabManager(app)).toBe(true);
  });

  it('creates an id that maps back to the group id', () => {
    const app = tabManagerService.createTabManagerApp(makeGroup());

    expect(tabManagerService.getGroupIdFromTabManagerId(app.id)).toBe(
      'group-1',
    );
  });
});

describe('handleTabManagerClose', () => {
  it('removes each window, destroys both groups, then closes the app', () => {
    const group = makeGroup();

    const actions = tabManagerService.handleTabManagerClose({
      appId: 'tab-manager-group-1',
      groupId: 'group-1',
      group,
      dispatch: jest.fn(),
    });

    expect(actions).toEqual([
      {
        type: 'REMOVE_WINDOW_FROM_GROUP',
        payload: {
          windowId: 'notes',
          groupId: 'group-1',
          tabGroupId: 'tabs-1',
        },
      },
      {
        type: 'REMOVE_WINDOW_FROM_GROUP',
        payload: {
          windowId: 'browser',
          groupId: 'group-1',
          tabGroupId: 'tabs-1',
        },
      },
      { type: 'DESTROY_WINDOW_GROUP', payload: { groupId: 'group-1' } },
      { type: 'DESTROY_TAB_GROUP', payload: { tabGroupId: 'tabs-1' } },
      { type: 'CLOSE_APP', payload: 'tab-manager-group-1' },
    ]);
  });

  it('still destroys the groups when the group has no windows', () => {
    const actions = tabManagerService.handleTabManagerClose({
      appId: 'tab-manager-group-1',
      group: makeGroup({ windows: [] }),
    });

    expect(actions.map((action) => action.type)).toEqual([
      'DESTROY_WINDOW_GROUP',
      'DESTROY_TAB_GROUP',
      'CLOSE_APP',
    ]);
  });

  it('only closes the app when the group is missing', () => {
    const actions = tabManagerService.handleTabManagerClose({
      appId: 'tab-manager-gone',
      groupId: 'gone',
      group: undefined,
    });

    expect(actions).toEqual([
      { type: 'CLOSE_APP', payload: 'tab-manager-gone' },
    ]);
  });

  it('returns the actions without dispatching them', () => {
    const dispatch = jest.fn();

    tabManagerService.handleTabManagerClose({
      appId: 'tab-manager-group-1',
      group: makeGroup(),
      dispatch,
    });

    expect(dispatch).not.toHaveBeenCalled();
  });
});

describe('isTabManager', () => {
  it('is true for a tab-manager component with the prefixed id', () => {
    expect(
      tabManagerService.isTabManager({
        id: 'tab-manager-abc',
        component: 'tab-manager',
      }),
    ).toBe(true);
  });

  it('is false when the component is not tab-manager', () => {
    expect(
      tabManagerService.isTabManager({
        id: 'tab-manager-abc',
        component: 'notes',
      }),
    ).toBe(false);
  });

  it('is false when the id does not start with the prefix', () => {
    expect(
      tabManagerService.isTabManager({ id: 'notes', component: 'tab-manager' }),
    ).toBe(false);
  });

  it('is false for a regular app', () => {
    expect(
      tabManagerService.isTabManager({ id: 'notes', component: 'notes' }),
    ).toBe(false);
  });
});

describe('getGroupIdFromTabManagerId', () => {
  it('strips the prefix', () => {
    expect(
      tabManagerService.getGroupIdFromTabManagerId('tab-manager-xyz'),
    ).toBe('xyz');
  });

  it('returns the id unchanged when there is no prefix', () => {
    expect(tabManagerService.getGroupIdFromTabManagerId('xyz')).toBe('xyz');
  });
});

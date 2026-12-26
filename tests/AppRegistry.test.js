/**
 * @fileoverview Unit tests for AppRegistry (#105)
 *
 * The registry is the single source of truth for built-in apps. These tests
 * lock in that contract: a stable set of apps, unique ids/component keys and
 * well-formed App definitions.
 */

import appRegistry from '../src/system/services/AppRegistry';

describe('AppRegistry.getAllApps', () => {
  test('returns a non-empty list of app definitions', () => {
    const apps = appRegistry.getAllApps();

    expect(Array.isArray(apps)).toBe(true);
    expect(apps.length).toBeGreaterThan(0);
  });

  test('exposes the expected built-in apps by id', () => {
    const ids = appRegistry.getAllApps().map((app) => app.id);

    expect(ids).toEqual(
      expect.arrayContaining([
        'notes',
        'settings',
        'browser',
        'monitor',
        'filemanager',
        'calculator',
        'appstore',
        'weather',
        'music-player',
        'photos',
        'paint',
        'games',
        'todo',
        'calendar',
        'clock',
        'reminders',
      ]),
    );
  });

  test('every app has a unique id', () => {
    const ids = appRegistry.getAllApps().map((app) => app.id);

    expect(new Set(ids).size).toBe(ids.length);
  });

  test('every app has a unique component key', () => {
    const keys = appRegistry
      .getAllApps()
      .map((app) => app.component)
      .filter(Boolean);

    expect(keys.length).toBe(appRegistry.getAllApps().length);
    expect(new Set(keys).size).toBe(keys.length);
  });

  test('every app definition carries the required fields', () => {
    appRegistry.getAllApps().forEach((app) => {
      expect(typeof app.id).toBe('string');
      expect(app.id.length).toBeGreaterThan(0);
      expect(typeof app.name).toBe('string');
      expect(app.name.length).toBeGreaterThan(0);
      expect(typeof app.icon).toBe('string');
      expect(typeof app.component).toBe('string');
    });
  });

  test('returns the same shared instance list across calls (singleton)', () => {
    expect(appRegistry.getAllApps()).toBe(appRegistry.getAllApps());
  });
});

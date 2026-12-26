// Built-in app icons (#83): every built-in app uses an SVG from the shared
// set in public/icons/apps, and each SVG follows the same tile.

import fs from 'fs';
import path from 'path';

import AppStoreApp from '@/system/apps/AppStoreApp';
import BrowserApp from '@/system/apps/BrowserApp';
import Calculator from '@/system/apps/Calculator';
import CalendarApp from '@/system/apps/CalendarApp';
import ClockApp from '@/system/apps/ClockApp';
import FilemanagerApp from '@/system/apps/FilemanagerApp';
import GamesApp from '@/system/apps/GamesApp';
import MonitorApp from '@/system/apps/MonitorApp';
import MusicPlayerApp from '@/system/apps/MusicPlayerApp';
import NotesApp from '@/system/apps/NotesApp';
import PhotosApp from '@/system/apps/PhotosApp';
import PaintApp from '@/system/apps/PaintApp';
import RemindersApp from '@/system/apps/RemindersApp';
import SettingsApp from '@/system/apps/SettingsApp';
import TextEditorApp from '@/system/apps/TextEditorApp';
import TerminalApp from '@/system/apps/TerminalApp';
import TodoApp from '@/system/apps/TodoApp';
import WeatherApp from '@/system/apps/WeatherApp';

const apps = [
  AppStoreApp,
  BrowserApp,
  Calculator,
  CalendarApp,
  ClockApp,
  FilemanagerApp,
  GamesApp,
  MonitorApp,
  MusicPlayerApp,
  NotesApp,
  PhotosApp,
  PaintApp,
  RemindersApp,
  SettingsApp,
  TextEditorApp,
  TerminalApp,
  TodoApp,
  WeatherApp,
];
const publicDir = path.join(__dirname, '..', 'public');

describe('built-in app icons', () => {
  it.each(apps.map((app) => [app.id, app]))(
    '%s uses its SVG from the shared set',
    (id, app) => {
      expect(app.icon).toBe(`/icons/apps/${id}.svg`);
      expect(fs.existsSync(path.join(publicDir, app.icon))).toBe(true);
    },
  );

  it.each(apps.map((app) => [app.id, app]))(
    '%s icon uses the shared tile and is labelled',
    (_id, app) => {
      const svg = fs.readFileSync(path.join(publicDir, app.icon), 'utf8');
      expect(svg).toContain('viewBox="0 0 64 64"');
      expect(svg).toContain(
        '<rect x="2" y="2" width="60" height="60" rx="14" fill="url(#bg)"/>',
      );
      expect(svg).toContain(`aria-label="${app.name}"`);
    },
  );

  it('has no leftover icons for apps that no longer exist', () => {
    const files = fs.readdirSync(path.join(publicDir, 'icons', 'apps'));
    const svgs = files.filter((f) => f.endsWith('.svg')).sort();
    expect(svgs).toEqual(apps.map((app) => `${app.id}.svg`).sort());
  });
});

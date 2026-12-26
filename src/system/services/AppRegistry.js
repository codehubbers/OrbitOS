// src/services/AppRegistry.js

import NotesApp from '../apps/NotesApp';
import SettingsApp from '../apps/SettingsApp';
import BrowserApp from '../apps/BrowserApp';
import MonitorApp from '../apps/MonitorApp';
import FilemanagerApp from '../apps/FilemanagerApp';
import Calculator from '../apps/Calculator';
import AppStoreApp from '../apps/AppStoreApp';
import WeatherApp from '../apps/WeatherApp';
import MusicPlayerApp from '../apps/MusicPlayerApp';
import PhotosApp from '../apps/PhotosApp';
import PaintApp from '../apps/PaintApp';
import GamesApp from '../apps/GamesApp';
import TextEditorApp from '../apps/TextEditorApp';
import TerminalApp from '../apps/TerminalApp';
import TodoApp from '../apps/TodoApp';
import CalendarApp from '../apps/CalendarApp';
import ClockApp from '../apps/ClockApp';
import RemindersApp from '../apps/RemindersApp';

/**
 * A central registry for all available applications.
 * This provides a single source of truth for the entire OS.
 * To add a new app, simply create its definition and import it here.
 */
class AppRegistry {
  constructor() {
    this.apps = [
      NotesApp,
      SettingsApp,
      BrowserApp,
      MonitorApp,
      FilemanagerApp,
      Calculator,
      AppStoreApp,
      WeatherApp,
      MusicPlayerApp,
      PhotosApp,
      PaintApp,
      GamesApp,
      TextEditorApp,
      TerminalApp,
      TodoApp,
      CalendarApp,
      ClockApp,
      RemindersApp,
    ];
  }

  /**
   * Returns a list of all registered applications.
   * @returns {App[]} An array of App instances.
   */
  getAllApps() {
    return this.apps;
  }
}

const appRegistry = new AppRegistry();

export default appRegistry;

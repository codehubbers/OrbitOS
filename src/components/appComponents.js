// The React component behind each built-in app's `component` key. Shared by
// Desktop (one window per app) and TabManager (grouped apps as tabs), so an
// app that opens in a window also opens in a tab.
import NotesApp from '@/pages/apps/notes';
import BrowserApp from '@/pages/apps/browser';
import SettingsApp from '@/pages/apps/settings';
import MonitorApp from '@/pages/apps/monitor';
import FilemanagerApp from '@/pages/apps/filemanager';
import Calculator from '@/pages/apps/calculator';
import AppStoreApp from '@/pages/apps/appstore';
import WeatherApp from '@/pages/apps/weather';
import MusicPlayerApp from '@/pages/apps/musicplayer';
import PhotosApp from '@/pages/apps/photos';
import PaintApp from '@/pages/apps/paint';
import GamesApp from '@/pages/apps/games';
import TextEditor from '@/pages/apps/texteditor';
import Terminal from '@/pages/apps/terminal';
import TodoApp from '@/pages/apps/todo';
import CalendarApp from '@/pages/apps/calendar';

const appComponents = {
  notes: NotesApp,
  browser: BrowserApp,
  settings: SettingsApp,
  monitor: MonitorApp,
  filemanager: FilemanagerApp,
  calculator: Calculator,
  appstore: AppStoreApp,
  weather: WeatherApp,
  musicplayer: MusicPlayerApp,
  photos: PhotosApp,
  paint: PaintApp,
  games: GamesApp,
  texteditor: TextEditor,
  terminal: Terminal,
  todo: TodoApp,
  calendar: CalendarApp,
};

export default appComponents;

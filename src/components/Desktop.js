// src/components/Desktop.js

import React, { useState, useEffect } from 'react';
import dynamic from 'next/dynamic';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/context/ThemeContext';
import { useSettings } from '@/context/SettingsContext';
import { useAuth } from '@/context/AuthContext';
import useStartupSound from '@/hooks/useStartupSound';
import useDesktopLayout from '@/hooks/useDesktopLayout';
import { useI18n } from '@/context/I18nContext';
import { useContextMenu } from '@/context/ContextMenuContext';

import AppIcon from './AppIcon';
import Window from './Window';
import EnhancedWindow from './EnhancedWindow';
import useAppServices from '@/hooks/useAppServices';
import Taskbar from './Taskbar';
import AvatarEditor from './AvatarEditor';
import LockScreen from './LockScreen';
import Launcher from './Launcher';
import TopBarService from '@/system/services/TopBarService';
import TopBarDropdownService from '@/system/services/TopBarDropdownService';
import TopBarInfoAboutService from '@/system/services/TopBarInfoAboutService';
import WindowTopBarKeyShortcutRegistrationService from '@/system/services/WindowTopBarKeyShortcutRegistrationService';
import AppRegistry from '@/system/services/AppRegistry';
import {
  createSandboxedAppDocument,
  isValidAppCode,
  isValidAppId,
  loadReactRuntime,
} from '@/lib/sandboxedApp';
import SettingsAppDefinition from '@/system/apps/SettingsApp';

import TaskReminders from './TaskReminders';
import CalendarReminders from './CalendarReminders';
import WeatherWidget from './WeatherWidget';
import { useLock } from '@/context/LockContext';

const AppLoading = () => (
  <div
    className="flex h-full min-h-24 items-center justify-center text-sm opacity-70"
    role="status"
  >
    Loading app...
  </div>
);

const appComponents = {
  notes: dynamic(() => import('@/pages/apps/notes'), {
    loading: AppLoading,
    ssr: false,
  }),
  browser: dynamic(() => import('@/pages/apps/browser'), {
    loading: AppLoading,
    ssr: false,
  }),
  settings: dynamic(() => import('@/pages/apps/settings'), {
    loading: AppLoading,
    ssr: false,
  }),
  monitor: dynamic(() => import('@/pages/apps/monitor'), {
    loading: AppLoading,
    ssr: false,
  }),
  filemanager: dynamic(() => import('@/pages/apps/filemanager'), {
    loading: AppLoading,
    ssr: false,
  }),
  calculator: dynamic(() => import('@/pages/apps/calculator'), {
    loading: AppLoading,
    ssr: false,
  }),
  appstore: dynamic(() => import('@/pages/apps/appstore'), {
    loading: AppLoading,
    ssr: false,
  }),
  weather: dynamic(() => import('@/pages/apps/weather'), {
    loading: AppLoading,
    ssr: false,
  }),
  musicplayer: dynamic(() => import('@/pages/apps/musicplayer'), {
    loading: AppLoading,
    ssr: false,
  }),
  photos: dynamic(() => import('@/pages/apps/photos'), {
    loading: AppLoading,
    ssr: false,
  }),
  paint: dynamic(() => import('@/pages/apps/paint'), {
    loading: AppLoading,
    ssr: false,
  }),
  games: dynamic(() => import('@/pages/apps/games'), {
    loading: AppLoading,
    ssr: false,
  }),
  terminal: dynamic(() => import('@/pages/apps/terminal'), {
    loading: AppLoading,
    ssr: false,
  }),
  texteditor: dynamic(() => import('@/pages/apps/texteditor'), {
    loading: AppLoading,
    ssr: false,
  }),
  todo: dynamic(() => import('@/pages/apps/todo'), {
    loading: AppLoading,
    ssr: false,
  }),
  calendar: dynamic(() => import('@/pages/apps/calendar'), {
    loading: AppLoading,
    ssr: false,
  }),
  'tab-manager': dynamic(() => import('./TabManager'), {
    loading: AppLoading,
    ssr: false,
  }),
};

// Dynamic app component for installed apps
const DynamicApp = ({ appId }) => {
  const [source, setSource] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    const loadApp = async () => {
      try {
        if (!isValidAppId(appId)) {
          throw new Error('Invalid app identifier.');
        }

        // Get app code from GitHub
        const runtimePromise = loadReactRuntime();
        const responsePromise = fetch(
          `https://raw.githubusercontent.com/codehubbers/OrbitOSPackages/main/${encodeURIComponent(appId)}/App.jsx`,
          { signal: controller.signal },
        );
        const [response, runtime] = await Promise.all([
          responsePromise,
          runtimePromise,
        ]);
        if (!response.ok) throw new Error('App could not be loaded.');
        const contentLength = Number(response.headers.get('content-length'));
        if (contentLength > 1024 * 1024) {
          throw new Error('App code is invalid or exceeds 1 MB.');
        }
        const appCode = await response.text();
        if (!isValidAppCode(appCode)) {
          throw new Error('App code is invalid or exceeds 1 MB.');
        }

        if (active) setSource(createSandboxedAppDocument(appCode, ...runtime));
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    };

    loadApp();
    return () => {
      active = false;
      controller.abort();
    };
  }, [appId]);

  if (loading)
    return React.createElement(
      'div',
      { style: { padding: '20px' } },
      'Loading app...',
    );
  if (error)
    return React.createElement(
      'div',
      { style: { padding: '20px', color: 'red' } },
      `Error: ${error}`,
    );
  if (!source)
    return React.createElement(
      'div',
      { style: { padding: '20px' } },
      'App not found',
    );

  return (
    <iframe
      title={`${appId} app`}
      srcDoc={source}
      sandbox="allow-scripts"
      referrerPolicy="no-referrer"
      className="h-full w-full border-0"
    />
  );
};

export default function Desktop() {
  const { state, dispatch } = useApp();
  const { theme } = useTheme();
  const { wallpaper, availableWallpapers, changeWallpaper } = useSettings();
  const { openMenu } = useContextMenu();
  const { user, refreshUser } = useAuth();
  // Plays the startup sound once per session when enabled in Settings.
  useStartupSound();
  // Lock screen (#98): Ctrl+Alt+L locks; unlocking checks the password on
  // the server. Windows stay mounted (inert) underneath. The state lives in
  // LockContext so the user menu can lock too; the idle timeout comes from
  // Settings → Security (see LockContent in _app.js).
  const { locked, unlock } = useLock();
  const [showAvatarEditor, setShowAvatarEditor] = useState(false);
  const { t } = useI18n();

  const desktopApps = AppRegistry.getAllApps();
  // Icon positions (#93): snapped to a grid, saved per user, re-flowed when
  // the window is too small. null until measured on the client.
  const { layout, grid, move, sortByName, autoArrange } =
    useDesktopLayout(desktopApps);

  const nextWallpaper = () => {
    if (!availableWallpapers?.length) return;
    const i = availableWallpapers.indexOf(wallpaper);
    changeWallpaper(availableWallpapers[(i + 1) % availableWallpapers.length]);
  };

  const openSettings = () => {
    dispatch({ type: 'OPEN_APP', payload: SettingsAppDefinition });
    dispatch({ type: 'SET_ACTIVE_APP', payload: SettingsAppDefinition.id });
  };

  const handleDesktopContextMenu = (e) => {
    // Only the empty desktop: windows, icons and the taskbar keep their own.
    if (e.target !== e.currentTarget) return;
    openMenu(
      e,
      [
        { label: t('desktop.sortByName'), onClick: sortByName },
        { label: t('desktop.autoArrange'), onClick: autoArrange },
        { separator: true },
        { label: t('desktop.nextWallpaper'), onClick: nextWallpaper },
        { label: t('desktop.settings'), onClick: openSettings },
      ],
      { label: t('desktop.menu') },
    );
  };

  const createAppServices = (app) => {
    if (app.id === 'notes') {
      const topBarService = new TopBarService(app.id, app.name, app.icon);
      const dropdownService = new TopBarDropdownService();
      const keyShortcutService =
        new WindowTopBarKeyShortcutRegistrationService();

      // Enhanced menu handlers
      const menuHandlers = {
        onNew: () => {
          // Create a new blank document
          const newNote = {
            id: Date.now().toString(),
            title: 'Untitled Note',
            content: '',
            createdAt: new Date().toISOString(),
          };

          // Save to localStorage or trigger state update
          const existingNotes = JSON.parse(
            localStorage.getItem('orbitos-notes') || '[]',
          );
          existingNotes.unshift(newNote);
          localStorage.setItem('orbitos-notes', JSON.stringify(existingNotes));

          // Reload the notes app to show new document
          window.dispatchEvent(new CustomEvent('notes-refresh'));
        },
        onOpen: () => {
          // Show document picker modal
          const event = new CustomEvent('show-notes-picker', {
            detail: { action: 'open' },
          });
          window.dispatchEvent(event);
        },
        onOpenLocal: () => {
          // Create file input for local file opening
          const fileInput = document.createElement('input');
          fileInput.type = 'file';
          fileInput.accept = '.txt,.md,.json,text/plain';
          fileInput.style.display = 'none';

          fileInput.onchange = (event) => {
            const file = event.target.files[0];
            if (!file) return;

            const reader = new FileReader();
            reader.onload = (e) => {
              const content = e.target.result;
              const newNote = {
                id: Date.now().toString(),
                title: file.name.replace(/\.[^/.]+$/, ''), // Remove extension
                content: content,
                createdAt: new Date().toISOString(),
                isLocalFile: true,
              };

              // Save to notes collection
              const existingNotes = JSON.parse(
                localStorage.getItem('orbitos-notes') || '[]',
              );
              existingNotes.unshift(newNote);
              localStorage.setItem(
                'orbitos-notes',
                JSON.stringify(existingNotes),
              );

              // Load this note
              window.dispatchEvent(
                new CustomEvent('notes-load', {
                  detail: { note: newNote },
                }),
              );
            };
            reader.readAsText(file);
          };

          document.body.appendChild(fileInput);
          fileInput.click();
          document.body.removeChild(fileInput);
        },
        onSave: async () => {
          const currentNote = JSON.parse(
            localStorage.getItem('orbitos-current-note') || '{}',
          );
          const textarea = document.querySelector('.notes-textarea');
          const content = textarea ? textarea.value : '';

          try {
            const response = await fetch('/api/files', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                id: currentNote._id, // Use database ID
                title: currentNote.title,
                content: content,
              }),
            });

            if (response.ok) {
              const { file } = await response.json();
              // Update current note with saved version from database
              localStorage.setItem(
                'orbitos-current-note',
                JSON.stringify(file),
              );
              window.dispatchEvent(
                new CustomEvent('show-notification', {
                  detail: {
                    message: 'Note saved successfully!',
                    type: 'success',
                  },
                }),
              );
            }
          } catch (error) {
            console.error('Save failed:', error);
          }
        },
        onSaveAs: async () => {
          const textarea = document.querySelector('.notes-textarea');
          const content = textarea ? textarea.value : '';
          const currentNote = JSON.parse(
            localStorage.getItem('orbitos-current-note') || '{}',
          );

          const fileName = prompt(
            'Save as:',
            currentNote.name || 'Untitled Note',
          );
          if (!fileName) return;

          try {
            const response = await fetch('/api/files', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                name: fileName,
                content: content,
              }),
            });

            if (response.ok) {
              const { file: savedFile } = await response.json();
              localStorage.setItem(
                'orbitos-current-note',
                JSON.stringify(savedFile),
              );

              window.dispatchEvent(
                new CustomEvent('notes-title-update', {
                  detail: { name: fileName }, // Update to use 'name'
                }),
              );

              window.dispatchEvent(
                new CustomEvent('show-notification', {
                  detail: {
                    message: `File saved as "${fileName}"`,
                    type: 'success',
                  },
                }),
              );
            }
          } catch (error) {
            console.error('Save As failed:', error);
            window.dispatchEvent(
              new CustomEvent('show-notification', {
                detail: { message: 'Failed to save file', type: 'error' },
              }),
            );
          }
        },
        onPrint: () => window.print(),
        onUndo: () => document.execCommand('undo'),
        onRedo: () => document.execCommand('redo'),
        onCut: () => document.execCommand('cut'),
        onCopy: () => document.execCommand('copy'),
        onPaste: () => document.execCommand('paste'),
        onFind: () => {
          window.dispatchEvent(
            new CustomEvent('toggle-find-replace', {
              detail: { show: true, mode: 'find' },
            }),
          );
        },
        onReplace: () => {
          window.dispatchEvent(
            new CustomEvent('toggle-find-replace', {
              detail: { show: true, mode: 'replace' },
            }),
          );
        },
        onFindInFiles: () => {},
        onFindNext: () => {
          window.dispatchEvent(new Event('find-next'));
        },
        onFindPrevious: () => {
          window.dispatchEvent(new Event('find-previous'));
        },
        onSelectFindNext: () => {
          const textarea = document.querySelector('.notes-textarea');
          if (textarea && textarea.selectionStart !== textarea.selectionEnd) {
            const selectedText = textarea.value.substring(
              textarea.selectionStart,
              textarea.selectionEnd,
            );
            window.dispatchEvent(
              new CustomEvent('find-text', {
                detail: { text: selectedText, forward: true },
              }),
            );
          }
        },
        onSelectFindPrevious: () => {},
        onFindVolatileNext: () => {},
        onFindVolatilePrevious: () => {},
        onIncrementalSearch: () => {},
        onSearchResults: () => {},
        onNextSearchResult: () => {},
        onPreviousSearchResult: () => {},
        onGoTo: () => {},
        onGoToMatchingBrace: () => {},
        onSelectBetween: () => {},
        onStyleAllOccurrences: () => {},
        onStyleOneToken: () => {},
        onClearStyle: () => {},
        onJumpUp: () => {},
        onJumpDown: () => {},
        onCopyStyledText: () => {},
        onFindInRange: () => {},
        hasChanges: false,
        hasSelection: false,
      };

      const fileDropdown = dropdownService.createFileDropdown(menuHandlers);
      const editDropdown = dropdownService.createEditDropdown(menuHandlers);
      const searchDropdown = dropdownService.createSearchDropdown(menuHandlers);
      dropdownService.addDropdown(fileDropdown.label, fileDropdown.items);
      dropdownService.addDropdown(editDropdown.label, editDropdown.items);
      dropdownService.addDropdown(searchDropdown.label, searchDropdown.items);

      const infoService = new TopBarInfoAboutService({ onShowAbout: () => {} });

      return {
        topBarService,
        dropdownService,
        infoService,
        keyShortcutService,
      };
    }
    return null;
  };

  // The same services for an app on every render, until its window closes.
  const getAppServices = useAppServices(state.openApps, createAppServices);

  const renderWindow = (app) => {
    const services = getAppServices(app);
    const AppComponent = appComponents[app.component];

    // Handle dynamic installed apps
    if (!AppComponent && app.component) {
      return (
        <Window key={app.id} app={app}>
          <DynamicApp appId={app.component} />
        </Window>
      );
    }

    if (!AppComponent)
      return (
        <div key={app.id}>App component not found for: {app.component}</div>
      );

    if (services) {
      return (
        <EnhancedWindow
          key={app.id}
          app={app}
          topBarService={services.topBarService}
          dropdownService={services.dropdownService}
          infoService={services.infoService}
          keyShortcutService={services.keyShortcutService}
        >
          <AppComponent {...services} />
        </EnhancedWindow>
      );
    }
    return (
      <Window key={app.id} app={app}>
        {app.component === 'tab-manager' ? (
          <AppComponent groupId={app.groupId} />
        ) : (
          <AppComponent />
        )}
      </Window>
    );
  };

  return (
    <>
      <div
        // React 18 has no boolean support for inert: '' turns it on.
        inert={locked ? '' : undefined}
        aria-hidden={locked || undefined}
        className={`h-screen w-screen relative overflow-hidden ${theme.desktop}`}
        style={{
          backgroundImage: `url(${wallpaper})`,
          backgroundSize: '100% 100%', // Ensures the whole image rendered
          backgroundPosition: 'center', // Centers the image
          backgroundRepeat: 'no-repeat', // Prevents the image from tiling
        }}
        onContextMenu={handleDesktopContextMenu}
      >
        {/* Desktop App Icons */}
        {layout &&
          desktopApps.map((app) => (
            <AppIcon
              key={app.id}
              app={app}
              cell={layout[app.id]}
              grid={grid}
              onMove={move}
            />
          ))}

        {/* Desktop Widgets */}
        <WeatherWidget />

        {/* To-Do reminders run here so they fire with the app closed. */}
        <TaskReminders />

        {/* Calendar reminders run here so they fire with the app closed. */}
        <CalendarReminders />

        {/* Open Application Windows */}
        {state.openApps.map((app) => renderWindow(app))}

        {/* Taskbar */}
        <Taskbar onAvatarEdit={() => setShowAvatarEditor(true)} />

        {/* Avatar Editor */}
        {showAvatarEditor && (
          <AvatarEditor
            currentAvatar={user?.avatar}
            onSave={async (avatarData) => {
              try {
                const response = await fetch('/api/users/avatar', {
                  method: 'PUT',
                  headers: {
                    'Content-Type': 'application/json',
                  },
                  body: JSON.stringify({ avatar: avatarData }),
                });

                if (!response.ok) {
                  throw new Error('Failed to save avatar');
                }

                console.log('Avatar saved successfully, refreshing user...');
                setShowAvatarEditor(false);
                // Refresh user data to show new avatar
                await refreshUser();
                console.log('User refreshed, new avatar should appear');
              } catch (error) {
                throw error; // Let AvatarEditor handle the error
              }
            }}
            onClose={() => setShowAvatarEditor(false)}
          />
        )}
      </div>
      {/* Ctrl+Space launcher (#96); off while the screen is locked. */}
      <Launcher disabled={locked} />
      {locked && (
        <LockScreen user={user} wallpaper={wallpaper} onUnlock={unlock} />
      )}
    </>
  );
}

import { useEffect, useRef } from 'react';
import { isEditableTarget } from '@/system/launcher/search';
import TabManagerService from '@/system/services/TabManagerService';

export const WINDOW_TOGGLE_MAXIMIZE_EVENT = 'orbitos:window-toggle-maximize';

export const WINDOW_SHORTCUTS = [
  { id: 'launcher', combos: ['Ctrl+Space'] },
  { id: 'lock', combos: ['Ctrl+Alt+L'] },
  { id: 'close', combos: ['Alt+Shift+W'] },
  { id: 'minimize', combos: ['Alt+Shift+M'] },
  { id: 'maximize', combos: ['Alt+Shift+Enter'] },
  { id: 'cycle', combos: ['Alt+Shift+ArrowLeft', 'Alt+Shift+ArrowRight'] },
];

/**
 * Resolves a keyboard event into a window-management action name, or null
 * when the event does not match a global window shortcut.
 */
export function getWindowShortcutAction(event) {
  if (!event || !event.altKey || !event.shiftKey) return null;
  if (event.ctrlKey || event.metaKey) return null;

  const key = (event.key || '').toLowerCase();
  const code = event.code || '';

  if (key === 'w' || code === 'KeyW') return 'close';
  if (key === 'm' || code === 'KeyM') return 'minimize';
  if (event.key === 'Enter' || code === 'Enter') return 'maximize';
  if (event.key === 'ArrowRight' || code === 'ArrowRight') {
    return 'cycle-next';
  }
  if (event.key === 'ArrowLeft' || code === 'ArrowLeft') {
    return 'cycle-prev';
  }

  return null;
}

/**
 * Picks the next top-level window to focus or restore when cycling.
 */
export function getNextWindowToFocus(openApps = [], activeApp, direction = 1) {
  const candidates = openApps.filter((app) => !app.groupId);
  if (candidates.length === 0) return null;

  const currentIndex = candidates.findIndex((app) => app.id === activeApp);
  if (currentIndex === -1) {
    return direction >= 0 ? candidates[0] : candidates[candidates.length - 1];
  }

  const nextIndex =
    (currentIndex + (direction >= 0 ? 1 : -1) + candidates.length) %
    candidates.length;
  return candidates[nextIndex];
}

/**
 * Registers desktop-wide keyboard shortcuts for the active window:
 * - Alt+Shift+W: Close active window
 * - Alt+Shift+M: Minimize active window
 * - Alt+Shift+Enter: Maximize or restore active window
 * - Alt+Shift+ArrowRight / ArrowLeft: Cycle active windows
 */
export default function useWindowShortcuts({
  openApps = [],
  activeApp = null,
  windowGroups = [],
  dispatch,
  disabled = false,
}) {
  const stateRef = useRef({ openApps, activeApp, windowGroups, dispatch });
  stateRef.current = { openApps, activeApp, windowGroups, dispatch };

  useEffect(() => {
    if (disabled) return undefined;

    const handleKeyDown = (event) => {
      if (event.defaultPrevented || isEditableTarget(event.target)) return;
      if (
        typeof document !== 'undefined' &&
        document.querySelector('dialog[open]')
      ) {
        return;
      }
      const action = getWindowShortcutAction(event);
      if (!action) return;

      const {
        openApps: apps,
        activeApp: currentId,
        windowGroups: groups,
        dispatch: runDispatch,
      } = stateRef.current;

      if (action === 'cycle-next' || action === 'cycle-prev') {
        const nextWindow = getNextWindowToFocus(
          apps,
          currentId,
          action === 'cycle-next' ? 1 : -1,
        );
        if (!nextWindow) return;
        event.preventDefault();
        event.stopPropagation();
        if (nextWindow.isMinimized) {
          runDispatch({
            type: 'RESTORE_APP',
            payload: { appId: nextWindow.id },
          });
        } else {
          runDispatch({ type: 'SET_ACTIVE_APP', payload: nextWindow.id });
        }
        return;
      }

      const activeWindow = apps.find((app) => app.id === currentId);
      if (!activeWindow) return;

      event.preventDefault();
      event.stopPropagation();

      if (action === 'close') {
        if (TabManagerService.isTabManager(activeWindow)) {
          const targetGroup = groups.find(
            (group) => group.id === activeWindow.groupId,
          );
          const actions = TabManagerService.handleTabManagerClose({
            appId: activeWindow.id,
            groupId: activeWindow.groupId,
            group: targetGroup,
            dispatch: runDispatch,
          });
          actions.forEach((item) => runDispatch(item));
        } else {
          runDispatch({ type: 'CLOSE_APP', payload: activeWindow.id });
        }
        return;
      }

      if (action === 'minimize') {
        runDispatch({
          type: 'MINIMIZE_APP',
          payload: { appId: activeWindow.id },
        });
        return;
      }

      if (action === 'maximize') {
        window.dispatchEvent(
          new CustomEvent(WINDOW_TOGGLE_MAXIMIZE_EVENT, {
            detail: { appId: activeWindow.id },
          }),
        );
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [disabled]);
}

// src/components/EnhancedWindow.js

import React, { useState, useRef, useEffect, useId } from 'react';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/context/ThemeContext';
import { motion, AnimatePresence } from 'framer-motion';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import SnapLayoutPicker from '@/system/components/SnapLayoutPicker';
import { focusRing } from '@/system/components/WindowTitleBar';
import getSnapLayoutPicker from '@/lib/snapLayoutPicker';
import { TASKBAR_HEIGHT } from '@/system/config/window';
import { WINDOW_TOGGLE_MAXIMIZE_EVENT } from '@/hooks/useWindowShortcuts';

const DEFAULT_SIZE = { width: 700, height: 500 };

export default function EnhancedWindow({
  app,
  children,
  topBarService,
  dropdownService,
  infoService,
  keyShortcutService,
}) {
  const { state, dispatch } = useApp();
  // Labels the window (role="dialog") with its title bar text (#81).
  const titleId = useId();
  const [size, setSize] = useState(DEFAULT_SIZE);
  const { theme } = useTheme();
  const [position, setPosition] = useState({
    x: 100 + Math.random() * 200,
    y: 100 + Math.random() * 100,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [isMaximized, setIsMaximized] = useState(false);
  const restorePosition = useRef(null);
  const [activeDropdown, setActiveDropdown] = useState(null);
  const [markdownActions, setMarkdownActions] = useState(null);
  const dragRef = useRef({ startX: 0, startY: 0 });
  const windowRef = useRef(null);

  useEffect(() => {
    if (!app.placement) return;
    setPosition(app.placement.position);
    setSize(app.placement.size);
    setIsMaximized(false);
    setIsDragging(false);
  }, [app.placement]);
  const snapPicker = getSnapLayoutPicker(app, state, dispatch);

  const handleMouseDown = (e) => {
    // A maximized window stays put, like the other app windows.
    if (isMaximized) {
      dispatch({ type: 'SET_ACTIVE_APP', payload: app.id });
      return;
    }
    setIsDragging(true);
    dragRef.current = {
      startX: e.clientX - position.x,
      startY: e.clientY - position.y,
    };
    dispatch({ type: 'SET_ACTIVE_APP', payload: app.id });
    if (windowRef.current) {
      windowRef.current.focus();
    }
  };

  const handleMouseMove = (e) => {
    if (!isDragging) return;
    setPosition({
      x: e.clientX - dragRef.current.startX,
      y: e.clientY - dragRef.current.startY,
    });
  };

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleClose = () => {
    dispatch({ type: 'CLOSE_APP', payload: app.id });
  };

  const handleMinimize = () => {
    dispatch({ type: 'MINIMIZE_APP', payload: { appId: app.id } });
  };

  const handleToggleMaximize = () => {
    if (isMaximized) {
      if (restorePosition.current) setPosition(restorePosition.current);
      setIsMaximized(false);
    } else {
      restorePosition.current = position;
      setIsDragging(false);
      setIsMaximized(true);
    }
  };

  const handleToggleAlwaysOnTop = () => {
    dispatch({ type: 'TOGGLE_ALWAYS_ON_TOP', payload: { appId: app.id } });
  };

  const toggleDropdown = (dropdownLabel) => {
    setActiveDropdown(activeDropdown === dropdownLabel ? null : dropdownLabel);
  };

  const handleMenuItemClick = (action) => {
    setActiveDropdown(null);
    if (action) action();
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = () => {
      setActiveDropdown(null);
    };

    if (activeDropdown) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [activeDropdown]);

  // Set window element for shortcut service
  useEffect(() => {
    if (keyShortcutService && windowRef.current) {
      keyShortcutService.windowElement = windowRef.current;
    }
  }, [keyShortcutService, app.isMinimized]);

  const toggleMaximizeRef = useRef(handleToggleMaximize);
  toggleMaximizeRef.current = handleToggleMaximize;

  useEffect(() => {
    const onToggleMaximize = (event) => {
      if (event.detail?.appId === app.id) {
        toggleMaximizeRef.current();
      }
    };
    window.addEventListener(WINDOW_TOGGLE_MAXIMIZE_EVENT, onToggleMaximize);
    return () =>
      window.removeEventListener(
        WINDOW_TOGGLE_MAXIMIZE_EVENT,
        onToggleMaximize,
      );
  }, [app.id]);

  return (
    <AnimatePresence>
      {!app.isMinimized && (
        <motion.div
          ref={windowRef}
          initial={{ scale: 0.8, opacity: 0, y: 50 }}
          animate={{ scale: 1, opacity: 1, y: 0 }}
          exit={{ scale: 0.8, opacity: 0, y: 50 }}
          transition={{ duration: 0.2, ease: 'easeOut' }}
          className={`absolute ${theme.window.bg} ${theme.window.border} border rounded-lg shadow-lg overflow-hidden`}
          data-testid={`app-window-${app.id}`}
          role="dialog"
          aria-labelledby={titleId}
          style={{
            left: isMaximized ? 0 : position.x,
            top: isMaximized ? 0 : position.y,
            width: isMaximized ? window.innerWidth : size.width,
            height: isMaximized
              ? window.innerHeight - TASKBAR_HEIGHT
              : size.height,
            zIndex: app.alwaysOnTop ? 10000 + app.zIndex : app.zIndex,
          }}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          tabIndex={-1}
        >
          {/* Top Window Bar */}
          <div
            className={`${theme.window.header} px-3 py-2 flex justify-between items-center window-drag border-b ${theme.app.border}`}
            data-testid="window-title-bar"
            style={{ height: '32px' }}
            onMouseDown={handleMouseDown}
            onDoubleClick={handleToggleMaximize}
          >
            <div className="flex items-center gap-2">
              {topBarService?.icon && (
                <img src={topBarService.icon} alt="" className="w-4 h-4" />
              )}
              <span
                id={titleId}
                className={`font-medium text-sm ${theme.window.text}`}
              >
                {topBarService?.getDisplayTitle() || app.name}
              </span>
            </div>
            <div
              className={`flex items-center gap-1 ${theme.window.text}`}
              data-testid="window-controls"
              onMouseDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              {snapPicker && <SnapLayoutPicker theme={theme} {...snapPicker} />}
              <button
                onClick={handleToggleAlwaysOnTop}
                className={`w-3 h-3 rounded-full transition-colors ${focusRing} ${
                  app.alwaysOnTop === true
                    ? 'bg-green-500 hover:bg-green-600'
                    : 'bg-gray-400 hover:bg-gray-500'
                }`}
                title={
                  app.alwaysOnTop
                    ? 'Disable Always on Top'
                    : 'Enable Always on Top'
                }
                aria-label={
                  app.alwaysOnTop
                    ? 'Disable always on top'
                    : 'Enable always on top'
                }
              />
              <button
                onClick={handleMinimize}
                className={`w-3 h-3 bg-yellow-500 hover:bg-yellow-600 rounded-full transition-colors ${focusRing}`}
                title="Minimize"
                aria-label="Minimize window"
              />
              <button
                onClick={handleToggleMaximize}
                className={`w-3 h-3 bg-blue-500 rounded-full hover:bg-blue-600 ${focusRing}`}
                title={isMaximized ? 'Restore' : 'Maximize'}
                aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
              />
              <button
                onClick={handleClose}
                className={`w-3 h-3 bg-red-500 rounded-full hover:bg-red-600 ${focusRing}`}
                title="Close"
                aria-label="Close window"
              />
            </div>
          </div>

          {/* Menu Bar */}
          {dropdownService && (
            <div
              className={`${theme.app.toolbar} px-3 py-1 flex items-center gap-4 text-sm relative`}
            >
              {dropdownService.getDropdowns().map((dropdown) => (
                <div key={dropdown.label} className="relative">
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      toggleDropdown(dropdown.label);
                    }}
                    className={`px-2 py-1 rounded ${theme.app.toolbarButton} ${
                      activeDropdown === dropdown.label
                        ? theme.app.toolbar_button_active
                        : ''
                    }`}
                  >
                    {dropdown.label}
                  </button>

                  {activeDropdown === dropdown.label && (
                    <div
                      className={`absolute top-full start-0 mt-1 rounded shadow-lg min-w-48 z-50 py-1 ${theme.app.dropdown_bg}`}
                    >
                      {dropdown.items.map((item, index) =>
                        item.type === 'separator' ? (
                          <hr
                            key={index}
                            className={`my-1 ${theme.app.border}`}
                          />
                        ) : (
                          <button
                            key={index}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={(e) => {
                              e.stopPropagation();
                              e.preventDefault();
                              handleMenuItemClick(item.action);
                            }}
                            disabled={item.disabled}
                            className={`w-full text-start px-3 py-2 flex justify-between items-center ${theme.app.text} ${
                              item.disabled
                                ? 'opacity-50 cursor-not-allowed'
                                : theme.app.dropdown_item_hover
                            }`}
                          >
                            <span>{item.label}</span>
                            {item.shortcut && (
                              <span
                                dir="ltr"
                                className={`text-xs ms-4 ${theme.app.text_subtle}`}
                              >
                                {item.shortcut}
                              </span>
                            )}
                          </button>
                        ),
                      )}
                    </div>
                  )}
                </div>
              ))}

              {/* Markdown Formatting Buttons */}
              {app.id === 'notes' && markdownActions && (
                <div
                  className={`flex items-center gap-1 ms-4 border-s ps-4 ${theme.app.border}`}
                >
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={markdownActions.handleBold}
                    className={`p-1 rounded font-bold text-xs ${theme.app.toolbarButton}`}
                    title="Bold"
                  >
                    B
                  </button>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={markdownActions.handleItalic}
                    className={`p-1 rounded italic text-xs ${theme.app.toolbarButton}`}
                    title="Italic"
                  >
                    I
                  </button>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={markdownActions.handleStrikethrough}
                    className={`p-1 rounded line-through text-xs ${theme.app.toolbarButton}`}
                    title="Strikethrough"
                  >
                    S
                  </button>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={markdownActions.handleCode}
                    className={`p-1 rounded font-mono text-xs ${theme.app.toolbarButton}`}
                    title="Code"
                  >
                    &lt;/&gt;
                  </button>
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={markdownActions.handleHeader}
                    className={`p-1 rounded font-bold text-xs ${theme.app.toolbarButton}`}
                    title="Header"
                  >
                    H
                  </button>
                </div>
              )}

              {infoService && (
                <div className="ms-auto">
                  <button
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={(e) => {
                      e.preventDefault();
                      infoService.getInfoIcon().onClick();
                    }}
                    className={`p-1 rounded ${theme.app.toolbarButton}`}
                    title="About"
                  >
                    <InformationCircleIcon className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Content Area */}
          <div
            className="flex-1 overflow-hidden"
            style={{ height: 'calc(100% - 64px)' }}
          >
            {React.cloneElement(children, { setMarkdownActions })}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

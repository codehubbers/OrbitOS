/**
 * @fileoverview WindowTitleBar - Title bar with controls
 */

import React, { memo } from 'react';
import SnapLayoutPicker from './SnapLayoutPicker';

// Visible keyboard focus for the title-bar controls (#81). `outline-current`
// draws the ring in the button's text colour, so the controls' container
// must carry the theme's window text colour (`theme.window.text`) for the
// ring to stay visible in every theme, including the dark ones.
export const focusRing =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';

const WindowTitleBar = ({
  app,
  titleId,
  snapPicker,
  theme,
  isMaximized,
  onMouseDown,
  onDoubleClick,
  onMinimize,
  onMaximize,
  onClose,
  onToggleAlwaysOnTop,
}) => {
  return (
    <div
      className={`${theme.window.header} px-3 py-2 flex justify-between items-center window-drag border-b select-none`}
      data-testid="window-title-bar"
      style={{ height: '32px', userSelect: 'none' }}
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
    >
      <span
        id={titleId}
        className={`font-medium text-sm ${theme.window.text} select-none`}
        style={{ userSelect: 'none' }}
      >
        {app.name}
      </span>
      <div
        className={`flex items-center gap-1 ${theme.window.text}`}
        data-testid="window-controls"
      >
        {snapPicker && <SnapLayoutPicker theme={theme} {...snapPicker} />}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleAlwaysOnTop();
          }}
          className={`w-3 h-3 rounded-full transition-colors ${focusRing} ${
            app.alwaysOnTop === true
              ? 'bg-green-500 hover:bg-green-600'
              : 'bg-gray-400 hover:bg-gray-500'
          }`}
          title={
            app.alwaysOnTop ? 'Disable Always on Top' : 'Enable Always on Top'
          }
          aria-label={
            app.alwaysOnTop ? 'Disable Always on Top' : 'Enable Always on Top'
          }
        />
        <button
          onClick={(e) => {
            e.stopPropagation();
            onMinimize();
          }}
          className={`w-3 h-3 bg-yellow-500 hover:bg-yellow-600 rounded-full transition-colors ${focusRing}`}
          title="Minimize"
          aria-label="Minimize window"
        />
        <button
          onClick={(e) => {
            e.stopPropagation();
            onMaximize();
          }}
          className={`w-3 h-3 bg-blue-500 rounded-full hover:bg-blue-600 ${focusRing}`}
          title={isMaximized ? 'Restore' : 'Maximize'}
          aria-label={isMaximized ? 'Restore window' : 'Maximize window'}
        />
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          className={`w-3 h-3 bg-red-500 rounded-full hover:bg-red-600 ${focusRing}`}
          title="Close"
          aria-label="Close window"
        />
      </div>
    </div>
  );
};

export default memo(WindowTitleBar);

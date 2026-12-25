import { useState, useEffect, useRef } from 'react';
import { useApp } from '@/context/AppContext';
import { useTheme } from '@/context/ThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import AppRegistry from '@/system/services/AppRegistry';
import UserProfileTooltip from './UserProfileTooltip';
import UserProfile from './UserProfile';
import AvatarEditor from './AvatarEditor';
import WindowGroupManager from '@/system/components/WindowGroupManager';
import MusicMiniPlayer from './MusicMiniPlayer';
import NotificationCenter from './NotificationCenter';
import WindowLayouts from './WindowLayouts';
import TaskbarClock from './TaskbarClock';
import { TOGGLE_LAUNCHER_EVENT } from './Launcher';
import { motion } from 'framer-motion';

// --- Style Constants ---
const separatorStyle = 'w-px h-8 shrink-0 bg-white/20';

// Visible keyboard focus for taskbar controls (#81). Uses `outline-current`
// so the ring follows the active theme's text colour (including High
// Contrast) instead of a single hard-coded colour.
const focusRing =
  'focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current';

// --- Sub-Components for Readability ---

/**
 * A helper component to display either a PNG icon or an emoji.
 */
const IconDisplay = ({ icon, alt, className }) => {
  // icon is optional for store packages (orbit.schema.json).
  const isImagePath = typeof icon === 'string' && icon.startsWith('/');
  return isImagePath ? (
    <img src={icon} alt={alt} draggable={false} className={className} />
  ) : (
    <span className={`flex items-center justify-center text-3xl ${className}`}>
      {icon || '📱'}
    </span>
  );
};

/**
 * The Start Menu icon, extracted for clarity.
 */
const StartIcon = () => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
    focusable="false"
  >
    <path
      d="M10 3H4C3.44772 3 3 3.44772 3 4V10C3 10.5523 3.44772 11 4 11H10C10.5523 11 11 10.5523 11 10V4C11 3.44772 10.5523 3 10 3Z"
      fill="white"
    ></path>
    <path
      d="M20 3H14C13.4477 3 13 3.44772 13 4V10C13 10.5523 13.4477 11 14 11H20C20.5523 11 21 10.5523 21 10V4C21 3.44772 20.5523 3 20 3Z"
      fill="white"
    ></path>
    <path
      d="M10 13H4C3.44772 13 3 13.4477 3 14V20C3 20.5523 3.44772 21 4 21H10C10.5523 21 11 20.5523 11 20V14C11 13.4477 10.5523 13 10 13Z"
      fill="white"
    ></path>
    <path
      d="M20 13H14C13.4477 13 13 13.4477 13 14V20C13 20.5523 13.4477 21 14 21H20C20.5523 21 21 20.5523 21 20V14C21 13.4477 20.5523 13 20 13Z"
      fill="white"
    ></path>
  </svg>
);

/**
 * Search/Launcher icon for the taskbar trigger button.
 */
const LauncherIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="11" cy="11" r="7" />
    <path d="m20 20-3.5-3.5" />
  </svg>
);

/**
 * Overflow icon for collapsing secondary widgets on narrow viewports.
 */
const OverflowIcon = () => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="5" cy="12" r="2" />
    <circle cx="12" cy="12" r="2" />
    <circle cx="19" cy="12" r="2" />
  </svg>
);

/**
 * Manages the Start Button and its pop-up menu.
 */
const StartButtonAndMenu = ({ apps, onAppClick, theme }) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef(null);
  const { t } = useI18n();
  // Built-in app names are translatable; unknown (store-installed) apps keep
  // the name their manifest shipped with.
  const appName = (app) => {
    const key = `apps.${app.id}`;
    const translated = t(key);
    return translated === key ? app.name : translated;
  };

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  return (
    <div className="relative shrink-0" ref={menuRef}>
      <motion.button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className={`w-11 h-11 sm:w-12 sm:h-12 flex items-center justify-center ${theme.glass} text-white rounded-xl shadow-lg hover:bg-white/20 ${focusRing}`}
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
        aria-label={t('taskbar.startMenu')}
        aria-haspopup="menu"
        aria-expanded={isOpen}
      >
        <StartIcon />
      </motion.button>
      {isOpen && (
        <div
          role="menu"
          aria-label={t('taskbar.startMenu')}
          className={`absolute bottom-16 left-0 ${theme.startMenu} rounded-lg shadow-lg p-2 min-w-56 max-h-[calc(100vh-5.5rem)] overflow-y-auto overscroll-contain`}
        >
          {apps.map((app) => (
            <button
              key={app.id}
              type="button"
              role="menuitem"
              onClick={() => {
                onAppClick(app);
                setIsOpen(false);
              }}
              className={`w-full text-left px-3 py-2 hover:bg-white/10 rounded flex items-center space-x-3 ${theme.text.startMenu} ${focusRing}`}
            >
              <IconDisplay
                icon={app.icon}
                alt={appName(app)}
                className="w-8 h-8 shrink-0"
              />
              <span>{appName(app)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

/**
 * Displays the icons for all currently open applications.
 */
const OpenAppsTray = ({ openApps, activeApp, onAppClick, theme, dispatch }) => {
  const { t } = useI18n();
  const appName = (app) => {
    const key = `apps.${app.id}`;
    const translated = t(key);
    return translated === key ? app.name : translated;
  };
  return (
    <div
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-hide py-1"
      aria-label={t('taskbar.openApps')}
    >
      {openApps.map((app) => {
        const isActive = activeApp === app.id && !app.isMinimized;
        const isMinimized = app.isMinimized;
        return (
          <motion.button
            key={app.id}
            type="button"
            onClick={() => {
              if (app.isMinimized) {
                dispatch({ type: 'RESTORE_APP', payload: { appId: app.id } });
              } else {
                onAppClick(app.id);
              }
            }}
            className={`relative w-11 h-11 sm:w-12 sm:h-12 shrink-0 flex items-center justify-center ${theme.glass} text-white rounded-xl shadow-lg hover:bg-white/20 transition-all ${focusRing} ${isMinimized ? 'opacity-60' : ''}`}
            whileHover={{ scale: 1.2, y: -5 }}
            whileTap={{ scale: 0.9 }}
            title={appName(app)}
            aria-label={appName(app)}
            aria-pressed={isActive}
          >
            <IconDisplay
              icon={app.icon}
              alt=""
              className="w-9 h-9 sm:w-10 sm:h-10"
            />
            <div
              aria-hidden="true"
              className={`absolute bottom-1 w-1.5 h-1.5 rounded-full transition-colors ${
                isActive
                  ? 'bg-white'
                  : isMinimized
                    ? 'bg-yellow-400'
                    : 'bg-gray-400'
              }`}
            />
          </motion.button>
        );
      })}
    </div>
  );
};

// --- The Main Taskbar Component ---

export default function Taskbar({ onAvatarEdit }) {
  const { state, dispatch } = useApp();
  const { theme } = useTheme();
  const { user } = useAuth();
  const { t } = useI18n();
  const [showUserTooltip, setShowUserTooltip] = useState(false);
  const [showUserProfile, setShowUserProfile] = useState(false);
  const [showWindowGroupManager, setShowWindowGroupManager] = useState(false);
  const [showOverflow, setShowOverflow] = useState(false);
  const overflowRef = useRef(null);
  const availableApps = AppRegistry.getAllApps();

  useEffect(() => {
    if (!showOverflow) return undefined;
    const handleOutside = (event) => {
      if (overflowRef.current && !overflowRef.current.contains(event.target)) {
        setShowOverflow(false);
      }
    };
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setShowOverflow(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showOverflow]);

  const openApp = (app) => {
    dispatch({ type: 'OPEN_APP', payload: app });
  };
  const toggleApp = (appId) => {
    dispatch({ type: 'TOGGLE_APP', payload: appId });
  };
  const openLauncher = () => {
    window.dispatchEvent(new Event(TOGGLE_LAUNCHER_EVENT));
  };

  const barSurface =
    theme.id === 'highContrast'
      ? 'bg-black border-t border-white'
      : 'bg-black/30 backdrop-blur-lg border-t border-white/20';

  return (
    <div
      role="region"
      aria-label={t('taskbar.label')}
      className={`fixed bottom-0 left-0 right-0 h-16 ${barSurface} text-white flex items-center justify-between gap-2 px-2 sm:px-4 z-50`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2">
        <StartButtonAndMenu
          apps={availableApps}
          onAppClick={openApp}
          theme={theme}
        />
        <motion.button
          type="button"
          onClick={openLauncher}
          className={`w-11 h-11 sm:w-12 sm:h-12 shrink-0 flex items-center justify-center ${theme.glass} text-white rounded-xl shadow-lg hover:bg-white/20 ${focusRing}`}
          whileHover={{ scale: 1.08 }}
          whileTap={{ scale: 0.92 }}
          title={t('taskbar.openLauncher')}
          aria-label={t('taskbar.openLauncher')}
        >
          <LauncherIcon />
        </motion.button>
        <div className={separatorStyle}></div>
        <OpenAppsTray
          openApps={state.openApps}
          activeApp={state.activeApp}
          onAppClick={toggleApp}
          theme={theme}
          dispatch={dispatch}
        />
      </div>

      <div className="relative flex shrink-0 items-center gap-1.5 sm:gap-3">
        <div ref={overflowRef} className="relative flex items-center">
          <button
            type="button"
            onClick={() => setShowOverflow((open) => !open)}
            className={`md:hidden rounded-lg p-2 text-white hover:bg-white/10 transition-colors ${focusRing}`}
            title={t('taskbar.moreWidgets')}
            aria-label={t('taskbar.moreWidgets')}
            aria-expanded={showOverflow}
          >
            <OverflowIcon />
          </button>

          <div
            className={
              showOverflow
                ? `flex w-max flex-nowrap items-center gap-2 whitespace-nowrap absolute bottom-16 end-0 z-50 rounded-xl border p-2 shadow-xl md:static md:w-auto md:flex md:gap-3 md:border-0 md:bg-transparent md:p-0 md:shadow-none ${
                    theme.id === 'highContrast'
                      ? 'bg-black border-white'
                      : 'bg-black/90 border-white/20'
                  }`
                : 'hidden md:flex md:items-center md:gap-3'
            }
          >
            <MusicMiniPlayer />
            <button
              type="button"
              onClick={() => {
                setShowOverflow(false);
                setShowWindowGroupManager(true);
              }}
              className={`flex h-9 min-w-9 items-center justify-center gap-2 rounded-lg p-2 lg:px-3 text-white hover:bg-white/10 transition-colors ${focusRing}`}
              title={t('taskbar.windowGroupManager')}
              aria-label={t('taskbar.windowGroupManager')}
              aria-haspopup="dialog"
            >
              <span
                className="flex h-5 w-5 items-center justify-center text-base leading-none text-white"
                aria-hidden="true"
              >
                📁
              </span>
              <span className="text-white text-sm font-medium hidden lg:inline">
                {t('taskbar.groups')}
              </span>
            </button>
            <div className={`hidden md:block ${separatorStyle}`}></div>
            <WindowLayouts
              userId={user?._id || user?.id || null}
              state={state}
              dispatch={dispatch}
              availableApps={availableApps}
              theme={theme}
            />
          </div>
        </div>

        <div className="relative shrink-0">
          <motion.button
            type="button"
            onMouseEnter={() => setShowUserTooltip(true)}
            onMouseLeave={() => setShowUserTooltip(false)}
            onClick={() => setShowUserProfile(true)}
            className={`flex items-center space-x-2 px-2 sm:px-3 py-2 rounded-lg text-white hover:bg-white/10 transition-colors ${focusRing}`}
            whileHover={{ scale: 1.05 }}
            title={t('taskbar.signedInAs', {
              name: user?.displayName || user?.username,
            })}
            aria-label={t('taskbar.signedInAs', {
              name: user?.displayName || user?.username,
            })}
            aria-haspopup="dialog"
          >
            <div className="w-8 h-8 bg-blue-600 rounded-full flex items-center justify-center overflow-hidden">
              {user?.avatar ? (
                <img
                  src={user.avatar}
                  alt={t('taskbar.avatarAlt')}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-white font-semibold text-sm">
                  {user?.displayName?.charAt(0).toUpperCase() ||
                    user?.username?.charAt(0).toUpperCase()}
                </span>
              )}
            </div>
            <span className="text-white text-sm font-medium hidden lg:block">
              {user?.displayName || user?.username}
            </span>
          </motion.button>
          <UserProfileTooltip show={showUserTooltip} />
        </div>
        <div className={`hidden sm:block ${separatorStyle}`}></div>
        <NotificationCenter />
        <TaskbarClock />
      </div>

      {showUserProfile && (
        <UserProfile
          onClose={() => setShowUserProfile(false)}
          onAvatarEdit={() => {
            setShowUserProfile(false);
            if (onAvatarEdit) onAvatarEdit();
          }}
        />
      )}

      {/* Window Management Modals */}
      {showWindowGroupManager && (
        <WindowGroupManager
          isVisible={showWindowGroupManager}
          onClose={() => setShowWindowGroupManager(false)}
        />
      )}
    </div>
  );
}

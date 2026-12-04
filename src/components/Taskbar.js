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
import { motion } from 'framer-motion';

// --- Style Constants ---
const separatorStyle = 'w-px h-8 bg-white/20';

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
    <div className="relative" ref={menuRef}>
      <motion.button
        onClick={() => setIsOpen(!isOpen)}
        className={`w-12 h-12 flex items-center justify-center ${theme.glass} rounded-xl shadow-lg hover:bg-white/20 ${focusRing}`}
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
          className={`absolute bottom-16 left-0 ${theme.startMenu} rounded-lg shadow-lg p-2 min-w-56`}
        >
          {apps.map((app) => (
            <button
              key={app.id}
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
                className="w-8 h-8"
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
    <div className="flex items-center space-x-1">
      {openApps.map((app) => {
        const isActive = activeApp === app.id && !app.isMinimized;
        const isMinimized = app.isMinimized;
        return (
          <motion.button
            key={app.id}
            onClick={() => {
              if (app.isMinimized) {
                dispatch({ type: 'RESTORE_APP', payload: { appId: app.id } });
              } else {
                onAppClick(app.id);
              }
            }}
            className={`w-12 h-12 flex items-center justify-center ${theme.glass} rounded-xl shadow-lg hover:bg-white/20 transition-all ${focusRing} ${isMinimized ? 'opacity-60' : ''}`}
            whileHover={{ scale: 1.2, y: -5 }}
            whileTap={{ scale: 0.9 }}
            title={appName(app)}
            aria-label={
              isMinimized
                ? t('taskbar.restoreApp', { name: appName(app) })
                : t('taskbar.openApp', { name: appName(app) })
            }
            aria-pressed={isActive}
          >
            <IconDisplay icon={app.icon} alt="" className="w-10 h-10" />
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

/**
 * A self-contained, hydration-safe clock component with calendar popup.
 */
const Clock = () => {
  const { t, locale } = useI18n();
  const [time, setTime] = useState(null);
  const [date, setDate] = useState(null);
  const [showCalendar, setShowCalendar] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);
  const [showMonthPicker, setShowMonthPicker] = useState(false);
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth());
  const calendarRef = useRef(null);
  const yearListRef = useRef(null);

  useEffect(() => {
    // Formats follow the in-app language (#100), not the browser locale.
    const updateTime = () => {
      const now = new Date();
      setTime(
        new Intl.DateTimeFormat(locale, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }).format(now),
      );
      setDate(
        new Intl.DateTimeFormat(locale, {
          weekday: 'short',
          month: 'short',
          day: 'numeric',
        }).format(now),
      );
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, [locale]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (calendarRef.current && !calendarRef.current.contains(event.target)) {
        setShowCalendar(false);
        setShowYearPicker(false);
        setShowMonthPicker(false);
      }
    };
    if (showCalendar) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showCalendar]);

  useEffect(() => {
    if (showYearPicker && yearListRef.current) {
      const currentYear = new Date().getFullYear();
      const yearElement = yearListRef.current.querySelector(
        `[data-year="${currentYear}"]`,
      );
      if (yearElement) {
        yearElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [showYearPicker]);

  const generateCalendar = () => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth();
    const today = now.getDate();

    const firstDay = new Date(selectedYear, selectedMonth, 1).getDay();
    const daysInMonth = new Date(selectedYear, selectedMonth + 1, 0).getDate();

    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`} className="w-8 h-8"></div>);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const isToday =
        day === today &&
        selectedMonth === currentMonth &&
        selectedYear === currentYear;
      days.push(
        <div
          key={day}
          className={`w-8 h-8 flex items-center justify-center text-sm rounded ${
            isToday ? 'bg-blue-400 text-white' : 'text-white hover:bg-white/10'
          }`}
        >
          {day}
        </div>,
      );
    }

    return days;
  };

  const generateYears = () => {
    const currentYear = new Date().getFullYear();
    const years = [];
    for (let year = 1960; year <= currentYear + 2; year++) {
      years.push(
        <div
          key={year}
          data-year={year}
          onClick={() => {
            setSelectedYear(year);
            setShowYearPicker(false);
            setShowMonthPicker(true);
          }}
          className={`px-3 py-2 text-center cursor-pointer rounded ${
            year === currentYear
              ? 'bg-blue-400 text-white'
              : 'text-white hover:bg-white/10'
          }`}
        >
          {year}
        </div>,
      );
    }
    return years;
  };

  const generateMonths = () => {
    const currentMonth = new Date().getMonth();
    const currentYear = new Date().getFullYear();
    const monthFmt = new Intl.DateTimeFormat(locale, { month: 'short' });
    const months = Array.from({ length: 12 }, (_, i) =>
      monthFmt.format(new Date(2020, i, 1)),
    );

    return months.map((month, index) => {
      const isCurrentMonth =
        index === currentMonth && selectedYear === currentYear;
      return (
        <div
          key={index}
          onClick={() => {
            setSelectedMonth(index);
            setShowMonthPicker(false);
          }}
          className={`px-3 py-2 text-center cursor-pointer rounded ${
            isCurrentMonth
              ? 'bg-blue-400 text-white'
              : 'text-white hover:bg-white/10'
          }`}
        >
          {month}
        </div>
      );
    });
  };

  // Weekday headers follow the selected language too (2023-01-01 was a
  // Sunday, so this walks Sunday through Saturday).
  const weekdayFmt = new Intl.DateTimeFormat(locale, { weekday: 'short' });
  const weekdayNames = Array.from({ length: 7 }, (_, i) =>
    weekdayFmt.format(new Date(2023, 0, 1 + i)),
  );

  return (
    <div className="relative" ref={calendarRef}>
      <motion.button
        onClick={() => {
          setShowCalendar(!showCalendar);
          setShowYearPicker(false);
          setShowMonthPicker(false);
        }}
        className={`text-white text-sm font-medium hover:bg-white/10 px-2 py-1 rounded transition-colors ${focusRing}`}
        data-testid="clock"
        title={t('taskbar.calendar')}
        aria-haspopup="dialog"
        aria-expanded={showCalendar}
        whileHover={{ scale: 1.05 }}
      >
        <div className="text-right">
          <div>{time || ''}</div>
          <div className="text-xs opacity-80">{date || ''}</div>
        </div>
      </motion.button>

      {showCalendar && (
        <div className="absolute bottom-16 right-0 space-y-2">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-slate-800/90 backdrop-blur-lg rounded-lg shadow-xl p-4 min-w-64 text-center"
          >
            <div className="text-white text-2xl font-mono font-bold">
              {time || ''}
            </div>
            <div className="text-gray-300 text-sm">{date || ''}</div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-slate-800/90 backdrop-blur-lg rounded-lg shadow-xl p-4 min-w-64"
          >
            {showYearPicker ? (
              <div className="h-64">
                <div className="text-white text-center mb-3 font-medium">
                  {t('taskbar.selectYear')}
                </div>
                <div
                  ref={yearListRef}
                  className="h-48 overflow-y-auto space-y-1"
                >
                  {generateYears()}
                </div>
              </div>
            ) : showMonthPicker ? (
              <div className="h-64">
                <div className="text-white text-center mb-3 font-medium">
                  {t('taskbar.selectMonthYear', { year: selectedYear })}
                </div>
                <div className="grid grid-cols-3 gap-2 h-48 overflow-y-auto">
                  {generateMonths()}
                </div>
              </div>
            ) : (
              <>
                <button
                  onClick={() => {
                    setSelectedYear(new Date().getFullYear());
                    setShowYearPicker(true);
                  }}
                  className="text-white text-center mb-3 font-medium w-full hover:bg-white/10 rounded px-2 py-1"
                >
                  {new Intl.DateTimeFormat(locale, {
                    month: 'long',
                    year: 'numeric',
                  }).format(new Date(selectedYear, selectedMonth))}
                </button>
                <div className="grid grid-cols-7 gap-1 mb-2">
                  {weekdayNames.map((day) => (
                    <div
                      key={day}
                      className="w-8 h-8 flex items-center justify-center text-xs text-gray-400 font-medium"
                    >
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {generateCalendar()}
                </div>
              </>
            )}
          </motion.div>
        </div>
      )}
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
  const availableApps = AppRegistry.getAllApps();

  const openApp = (app) => {
    dispatch({ type: 'OPEN_APP', payload: app });
  };
  const toggleApp = (appId) => {
    dispatch({ type: 'TOGGLE_APP', payload: appId });
  };

  return (
    <div
      role="toolbar"
      aria-label={t('taskbar.label')}
      className="fixed bottom-0 left-0 right-0 h-16 bg-black/30 backdrop-blur-lg border-t border-white/20 flex items-center justify-between px-4 z-50"
    >
      <div className="flex items-center space-x-2">
        <StartButtonAndMenu
          apps={availableApps}
          onAppClick={openApp}
          theme={theme}
        />
        <div className={separatorStyle}></div>
        <OpenAppsTray
          openApps={state.openApps}
          activeApp={state.activeApp}
          onAppClick={toggleApp}
          theme={theme}
          dispatch={dispatch}
        />
      </div>
      <div className="flex items-center space-x-4">
        <MusicMiniPlayer />
        <div className="relative">
          <motion.button
            onMouseEnter={() => setShowUserTooltip(true)}
            onMouseLeave={() => setShowUserTooltip(false)}
            onClick={() => setShowUserProfile(true)}
            className={`flex items-center space-x-2 px-3 py-2 rounded-lg hover:bg-white/10 transition-colors ${focusRing}`}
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
            <span className="text-white text-sm font-medium hidden sm:block">
              {user?.displayName || user?.username}
            </span>
          </motion.button>
          <UserProfileTooltip show={showUserTooltip} />
        </div>
        <div className={separatorStyle}></div>

        {/* Window Management Buttons */}
        <motion.button
          onClick={() => setShowWindowGroupManager(true)}
          className={`flex items-center space-x-2 px-3 py-2 rounded-lg hover:bg-white/10 transition-colors ${focusRing}`}
          whileHover={{ scale: 1.05 }}
          title={t('taskbar.windowGroupManager')}
          aria-label={t('taskbar.windowGroupManager')}
          aria-haspopup="dialog"
        >
          <span className="text-white text-lg" aria-hidden="true">
            📁
          </span>
          <span className="text-white text-sm font-medium hidden sm:block">
            {t('taskbar.groups')}
          </span>
        </motion.button>

        <div className={separatorStyle}></div>
        <Clock />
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

import { useEffect, useId, useRef, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { motion, AnimatePresence } from 'framer-motion';
import { useLock } from '@/context/LockContext';

export default function UserProfile({ onClose, onAvatarEdit }) {
  const { user, logout } = useAuth();
  const { lock } = useLock();
  const { t, locale } = useI18n();
  const headingId = useId();
  const dialogRef = useRef(null);
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showLockConfirm, setShowLockConfirm] = useState(false);

  // Give focus back to whatever opened the panel once it closes.
  useEffect(() => {
    const opener = document.activeElement;
    return () => opener?.focus?.();
  }, []);

  // Focus the panel when it opens, and again when the confirmation step
  // swaps the buttons out, so keyboard focus never falls back to the page.
  useEffect(() => {
    dialogRef.current?.focus();
  }, [showLogoutConfirm, showLockConfirm]);

  const handleLogout = async () => {
    await logout();
    onClose();
  };

  const handleLock = () => {
    lock();
    onClose();
  };

  const handleAvatarEdit = () => {
    if (onAvatarEdit) {
      onAvatarEdit();
    }
  };

  const handleBackdropClick = (e) => {
    if (e.target === e.currentTarget) {
      onClose();
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== 'Tab') return;

    // aria-modal hides the page behind from screen readers, so keep Tab
    // inside the panel too: wrap around at the first and last button.
    const buttons = dialogRef.current.querySelectorAll('button');
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    const active = document.activeElement;
    if (e.shiftKey && (active === first || active === dialogRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/60 backdrop-blur-md z-50"
        onClick={handleBackdropClick}
      >
        {/* Arrow indicators */}
        <motion.div
          aria-hidden="true"
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.1 }}
          className="absolute bottom-20 left-1/2 transform -translate-x-1/2 flex flex-col items-center space-y-1"
        >
          <div className="text-white/60 text-sm">↑</div>
          <div className="text-white/60 text-sm">↑</div>
          <div className="text-white/60 text-sm">↑</div>
        </motion.div>

        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={headingId}
          tabIndex={-1}
          onKeyDown={handleKeyDown}
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className="absolute bottom-0 left-0 right-0 mx-[25%] bg-gray-900/95 backdrop-blur-xl rounded-t-3xl border-t border-l border-r border-white/20 shadow-2xl focus:outline-none"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 id={headingId} className="text-2xl font-bold text-white">
                {t('userProfile.title')}
              </h2>
              <button
                onClick={onClose}
                className="text-gray-400 hover:text-white transition-colors text-xl"
                aria-label={t('userProfile.close')}
              >
                <span aria-hidden="true">✕</span>
              </button>
            </div>

            <div className="space-y-6">
              <div className="flex items-center space-x-4">
                <div className="relative">
                  <div className="w-16 h-16 bg-blue-600 rounded-full flex items-center justify-center overflow-hidden">
                    {user?.avatar ? (
                      <img
                        src={user.avatar}
                        alt={t('taskbar.avatarAlt')}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <span className="text-white font-semibold text-2xl">
                        {user?.displayName?.charAt(0).toUpperCase() ||
                          user?.username?.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={handleAvatarEdit}
                    className="absolute -bottom-1 -right-1 w-6 h-6 bg-blue-600 rounded-full flex items-center justify-center text-white text-sm hover:bg-blue-700 transition-colors"
                    title={t('userProfile.editAvatar')}
                    aria-label={t('userProfile.editAvatar')}
                  >
                    <span aria-hidden="true">✏️</span>
                  </button>
                </div>
                <div>
                  <p className="text-white font-semibold text-lg">
                    {user?.displayName || user?.username}
                  </p>
                  <p className="text-gray-400">{user?.email}</p>
                </div>
              </div>

              <div className="border-t border-white/20 pt-6">
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-400">
                      {t('userProfile.username')}
                    </span>
                    <span className="text-white font-medium">
                      {user?.username}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">
                      {t('userProfile.memberSince')}
                    </span>
                    <span className="text-white font-medium">
                      {user?.createdAt
                        ? new Date(user.createdAt).toLocaleDateString(locale)
                        : t('userProfile.notAvailable')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="border-t border-white/20 pt-6 space-y-3">
                {!showLogoutConfirm && !showLockConfirm ? (
                  <div className="flex flex-row space-x-3">
                    <button
                      onClick={() => setShowLockConfirm(true)}
                      className="w-full py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors font-medium"
                    >
                      {t('userProfile.lock')}
                    </button>
                    <button
                      onClick={() => setShowLogoutConfirm(true)}
                      className="w-full py-3 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-colors font-medium"
                    >
                      {t('userProfile.signOut')}
                    </button>
                  </div>
                ) : showLogoutConfirm ? (
                  <div className="space-y-3">
                    <p className="text-gray-300 text-center">
                      {t('userProfile.signOutConfirm')}
                    </p>
                    <div className="flex space-x-3">
                      <button
                        onClick={handleLogout}
                        className="flex-1 py-3 px-4 bg-red-600 hover:bg-red-700 text-white rounded-xl transition-colors font-medium"
                      >
                        {t('userProfile.signOutYes')}
                      </button>
                      <button
                        onClick={() => setShowLogoutConfirm(false)}
                        className="flex-1 py-3 px-4 bg-gray-600 hover:bg-gray-700 text-white rounded-xl transition-colors font-medium"
                      >
                        {t('userProfile.cancel')}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <p className="text-gray-300 text-center">
                      {t('userProfile.lockConfirm')}
                    </p>
                    <div className="flex space-x-3">
                      <button
                        onClick={() => handleLock()}
                        className="flex-1 py-3 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl transition-colors font-medium"
                      >
                        {t('userProfile.lockYes')}
                      </button>
                      <button
                        onClick={() => setShowLockConfirm(false)}
                        className="flex-1 py-3 px-4 bg-gray-600 hover:bg-gray-700 text-white rounded-xl transition-colors font-medium"
                      >
                        {t('userProfile.cancel')}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

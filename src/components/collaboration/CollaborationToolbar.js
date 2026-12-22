import React, { useState } from 'react';
import { useTheme } from '@/context/ThemeContext';
import {
  formatTypingUsers,
  getUserColor,
  getUserDisplayName,
  getUserInitials,
} from '@/lib/collaboration';

const CollaborationToolbar = ({
  activeUsers = [],
  presence = {},
  onShare,
  documentId,
  currentUserId = null,
}) => {
  const { theme } = useTheme();
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [shareEmail, setShareEmail] = useState('');
  const [sharePermission, setSharePermission] = useState('view');

  const presenceEntries = Object.values(presence || {});
  const collaborators =
    presenceEntries.length > 0 ? presenceEntries : activeUsers || [];
  const typingSummary = formatTypingUsers(collaborators, currentUserId);
  const borderClass = theme.window?.border || 'border-gray-300';

  const handleShareSubmit = () => {
    if (!shareEmail.trim() || !onShare) return;
    onShare(shareEmail.trim(), sharePermission);
    setShareEmail('');
    setShowShareDialog(false);
  };

  return (
    <div
      className={`relative flex flex-wrap items-center justify-between gap-2 p-2 border-b ${theme.app.toolbar}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-sm font-medium ${theme.app.text}`}>
          Collaborators:
        </span>

        {collaborators.length === 0 ? (
          <span className={`text-xs ${theme.app.text_subtle}`}>Only you</span>
        ) : (
          <div className="flex flex-wrap items-center gap-1.5" role="list">
            {collaborators.map((user) => {
              const displayName = getUserDisplayName(user);
              const color = user.color || getUserColor(user.userId);
              const isSelf =
                currentUserId && String(user.userId) === String(currentUserId);
              const lastSeenStr = user.lastSeen
                ? new Date(user.lastSeen).toLocaleTimeString()
                : user.timestamp
                  ? new Date(user.timestamp).toLocaleTimeString()
                  : 'now';

              return (
                <div
                  key={user.userId}
                  role="listitem"
                  className={`flex items-center gap-1.5 pl-1 pr-2.5 py-0.5 rounded-full border text-xs ${theme.app.bg} ${theme.app.text} ${borderClass}`}
                  style={{ borderColor: color }}
                  title={`${displayName} (Active: ${lastSeenStr})`}
                >
                  <span
                    className="relative inline-flex items-center justify-center w-5 h-5 rounded-full text-[10px] font-semibold text-white overflow-hidden shrink-0"
                    style={{ backgroundColor: color }}
                  >
                    {user.avatar ? (
                      <img
                        src={user.avatar}
                        alt={displayName}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      getUserInitials(displayName)
                    )}
                    <span
                      className="absolute bottom-0 right-0 w-1.5 h-1.5 bg-green-400 rounded-full ring-1 ring-white"
                      aria-hidden="true"
                    />
                  </span>
                  <span className="max-w-[120px] truncate">
                    {isSelf ? `${displayName} (you)` : displayName}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {typingSummary && (
          <span
            data-testid="typing-indicator"
            role="status"
            aria-live="polite"
            className={`text-xs italic ${theme.app.text_subtle}`}
          >
            {typingSummary}
          </span>
        )}
      </div>

      <div className="flex items-center space-x-2">
        <button
          type="button"
          onClick={() => setShowShareDialog((prev) => !prev)}
          disabled={!documentId}
          className={`px-3 py-1 rounded text-sm ${theme.app.button}`}
        >
          Share
        </button>
      </div>

      {/* Share Dialog */}
      {showShareDialog && (
        <div
          role="dialog"
          aria-label="Share Document"
          className={`absolute top-12 right-2 border rounded-lg shadow-lg p-4 z-50 w-72 ${theme.app.bg} ${theme.app.text} ${borderClass}`}
        >
          <h3 className="font-semibold mb-2">Share Document</h3>
          <input
            type="email"
            placeholder="Enter email"
            aria-label="Collaborator email"
            value={shareEmail}
            onChange={(e) => setShareEmail(e.target.value)}
            className={`border rounded px-2 py-1 mb-2 w-full ${theme.app.input}`}
          />
          <select
            aria-label="Permission level"
            value={sharePermission}
            onChange={(e) => setSharePermission(e.target.value)}
            className={`border rounded px-2 py-1 mb-3 w-full ${theme.app.input}`}
          >
            <option value="view">Can view</option>
            <option value="comment">Can comment</option>
            <option value="edit">Can edit</option>
          </select>
          <div className="flex space-x-2">
            <button
              type="button"
              onClick={handleShareSubmit}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white rounded px-3 py-1 text-sm"
            >
              Share
            </button>
            <button
              type="button"
              onClick={() => setShowShareDialog(false)}
              className={`flex-1 rounded px-3 py-1 text-sm ${theme.app.button}`}
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CollaborationToolbar;

// templates/app-template/advanced.js
// A complete OrbitOS app template with all features

import { useState, useEffect, useRef, useCallback } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useApp } from '@/context/AppContext';

export default function AdvancedApp() {
  const { theme } = useTheme();
  const { state } = useApp();
  const appTheme = theme.app;

  // State
  const [data, setData] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [isModified, setIsModified] = useState(false);

  // Refs
  const inputRef = useRef(null);

  // Load data from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('orbitos-myapp-data');
    if (saved) {
      try {
        setData(JSON.parse(saved));
      } catch (err) {
        console.error('Failed to parse saved data:', err);
      }
    }
  }, []);

  // Save data to localStorage when it changes
  useEffect(() => {
    if (data.length > 0) {
      localStorage.setItem('orbitos-myapp-data', JSON.stringify(data));
    }
  }, [data]);

  // Handle adding new item
  const handleAdd = useCallback(() => {
    if (!input.trim()) return;

    const newItem = {
      id: Date.now(),
      text: input.trim(),
      timestamp: new Date().toISOString(),
    };

    setData((prev) => [newItem, ...prev]);
    setInput('');
    setIsModified(true);
    setError(null);
  }, [input]);

  // Handle deleting item
  const handleDelete = useCallback((id) => {
    setData((prev) => prev.filter((item) => item.id !== id));
    setIsModified(true);
  }, []);

  // Handle clearing all data
  const handleClear = useCallback(() => {
    if (data.length === 0) return;

    const confirmed = window.confirm(
      'Are you sure you want to clear all data?'
    );

    if (confirmed) {
      setData([]);
      localStorage.removeItem('orbitos-myapp-data');
      setIsModified(false);
    }
  }, [data.length]);

  // Handle saving (simulated API call)
  const handleSave = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      // Simulate API call
      await new Promise((resolve) => setTimeout(resolve, 1000));

      // In a real app, you'd call your API here:
      // await fetch('/api/myapp/save', {
      //   method: 'POST',
      //   headers: { 'Content-Type': 'application/json' },
      //   body: JSON.stringify(data),
      // });

      setIsModified(false);
      console.log('Data saved successfully');
    } catch (err) {
      setError('Failed to save data: ' + err.message);
      console.error('Save error:', err);
    } finally {
      setIsLoading(false);
    }
  }, [data]);

  // Keyboard shortcuts (only when app is active)
  useEffect(() => {
    if (state.activeApp !== 'myapp') {
      return undefined;
    }

    const handleKeyDown = (e) => {
      // Skip if user is in an editable field (unless it's our input)
      if (
        e.target !== inputRef.current &&
        e.target.matches('input, textarea, [contenteditable="true"]')
      ) {
        return;
      }

      // Ctrl/Cmd + S - Save
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleSave();
      }

      // Ctrl/Cmd + N - Focus input
      if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
        e.preventDefault();
        inputRef.current?.focus();
      }

      // Escape - Clear input
      if (e.key === 'Escape' && e.target === inputRef.current) {
        setInput('');
      }

      // Enter - Add item (when input is focused)
      if (e.key === 'Enter' && e.target === inputRef.current) {
        e.preventDefault();
        handleAdd();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [state.activeApp, handleSave, handleAdd]);

  // Focus input when app becomes active
  useEffect(() => {
    if (state.activeApp === 'myapp') {
      inputRef.current?.focus();
    }
  }, [state.activeApp]);

  // Format timestamp for display
  const formatTime = (isoString) => {
    return new Date(isoString).toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <div className={`flex h-full flex-col ${appTheme.bg} ${appTheme.text}`}>
      {/* Toolbar */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 ${appTheme.toolbar}`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleSave}
            disabled={!isModified || isLoading}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${appTheme.toolbarButton}`}
            title="Save (Ctrl+S)"
          >
            {isLoading ? 'Saving...' : 'Save'}
          </button>

          <button
            type="button"
            onClick={handleClear}
            disabled={data.length === 0}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${appTheme.toolbarButton}`}
          >
            Clear All
          </button>
        </div>

        <div className={`text-xs ${appTheme.text_subtle}`}>
          {isModified && '• '}
          {data.length} {data.length === 1 ? 'item' : 'items'}
        </div>
      </div>

      {/* Error message */}
      {error && (
        <div
          role="alert"
          className="mx-3 mt-2 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {/* Input area */}
      <div className="border-b px-3 py-3">
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAdd();
              }
            }}
            placeholder="Type something and press Enter..."
            className={`flex-1 rounded-lg border px-3 py-2 text-sm focus:outline-none focus:ring-2 ${appTheme.border}`}
          />

          <button
            type="button"
            onClick={handleAdd}
            disabled={!input.trim()}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${appTheme.toolbarButton}`}
          >
            Add
          </button>
        </div>

        <p className={`mt-1 text-xs ${appTheme.text_subtle}`}>
          Shortcuts: Ctrl+N (focus input), Enter (add), Escape (clear)
        </p>
      </div>

      {/* Content area */}
      <div className="flex-1 overflow-auto p-3">
        {data.length === 0 ? (
          <div
            className={`flex h-full items-center justify-center ${appTheme.text_subtle}`}
          >
            <p className="text-center text-sm">
              No items yet. Add one above to get started!
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {data.map((item) => (
              <div
                key={item.id}
                className={`flex items-start justify-between gap-3 rounded-lg border p-3 transition-colors ${appTheme.border} hover:${appTheme.hover}`}
              >
                <div className="flex-1">
                  <p className="text-sm">{item.text}</p>
                  <p className={`mt-1 text-xs ${appTheme.text_subtle}`}>
                    {formatTime(item.timestamp)}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => handleDelete(item.id)}
                  className={`rounded px-2 py-1 text-xs text-red-600 transition-colors hover:bg-red-50 ${appTheme.toolbarButton}`}
                  aria-label={`Delete "${item.text}"`}
                >
                  Delete
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Status bar */}
      <div
        className={`flex items-center justify-between border-t px-4 py-2 text-xs ${theme.window.border} ${appTheme.text_subtle}`}
      >
        <span>My Advanced App v1.0</span>
        <span>Theme: {theme.name}</span>
      </div>
    </div>
  );
}

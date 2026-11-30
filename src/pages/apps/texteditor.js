// src/pages/apps/texteditor.js

import { useState, useRef, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';

export default function TextEditor() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [content, setContent] = useState('');
  const [filename, setFilename] = useState('untitled.txt');
  const [isModified, setIsModified] = useState(false);
  const [charCount, setCharCount] = useState(0);
  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(1);
  const fileInputRef = useRef(null);

  // Update counts whenever content changes
  useEffect(() => {
    setCharCount(content.length);

    const words = content
      .trim()
      .split(/\s+/)
      .filter((word) => word.length > 0);
    setWordCount(words.length);

    const lines = content.split('\n').length;
    setLineCount(lines);
  }, [content]);

  const handleContentChange = (e) => {
    setContent(e.target.value);
    setIsModified(true);
  };

  const handleNew = () => {
    if (isModified) {
      const confirmNew = window.confirm(
        'You have unsaved changes. Create a new file anyway?',
      );
      if (!confirmNew) return;
    }

    setContent('');
    setFilename('untitled.txt');
    setIsModified(false);
  };

  const handleOpen = () => {
    fileInputRef.current?.click();
  };

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      setContent(event.target.result);
      setFilename(file.name);
      setIsModified(false);
    };
    reader.readAsText(file);
  };

  const handleSave = () => {
    try {
      const blob = new Blob([content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setIsModified(false);
    } catch (error) {
      alert('Failed to save file: ' + error.message);
    }
  };

  const handleClear = () => {
    if (content.length === 0) return;

    const confirmClear = window.confirm(
      'Are you sure you want to clear all content?',
    );
    if (confirmClear) {
      setContent('');
      setIsModified(true);
    }
  };

  return (
    <div className={`flex h-full flex-col ${appTheme.bg}`}>
      {/* Toolbar */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 ${appTheme.toolbar}`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNew}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title="New file (Ctrl+N)"
          >
            New
          </button>

          <button
            type="button"
            onClick={handleOpen}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title="Open file (Ctrl+O)"
          >
            Open
          </button>

          <button
            type="button"
            onClick={handleSave}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title="Save file (Ctrl+S)"
          >
            Save
          </button>

          <div className={`mx-2 h-6 w-px ${theme.window.border}`} />

          <button
            type="button"
            onClick={handleClear}
            disabled={content.length === 0}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${appTheme.toolbarButton}`}
            title="Clear all content"
          >
            Clear
          </button>
        </div>

        <div
          className={`flex items-center gap-3 text-xs ${appTheme.text_subtle}`}
        >
          <span className="font-mono">
            {filename}
            {isModified && ' •'}
          </span>
        </div>
      </div>

      {/* Editor Area */}
      <div className="relative flex-1 overflow-hidden">
        <textarea
          value={content}
          onChange={handleContentChange}
          placeholder="Start typing..."
          spellCheck="true"
          className={`h-full w-full resize-none border-0 p-4 font-mono text-sm leading-relaxed focus:outline-none ${appTheme.bg} ${appTheme.text} placeholder:${appTheme.text_subtle}`}
          style={{
            tabSize: 4,
          }}
        />
      </div>

      {/* Status Bar */}
      <div
        className={`flex items-center justify-between gap-4 border-t px-4 py-2 text-xs ${theme.window.border} ${appTheme.text_subtle}`}
      >
        <div className="flex items-center gap-4">
          <span className="font-mono">Lines: {lineCount}</span>
          <span className="font-mono">Words: {wordCount}</span>
          <span className="font-mono">Characters: {charCount}</span>
        </div>

        <span className={`text-xs ${appTheme.text_subtle}`}>
          Plain Text Editor
        </span>
      </div>

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".txt,.md,.json,.js,.jsx,.ts,.tsx,.css,.html,.xml,.log"
        onChange={handleFileSelect}
        className="hidden"
      />
    </div>
  );
}

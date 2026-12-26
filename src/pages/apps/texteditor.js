// src/pages/apps/texteditor.js

import { useState, useRef, useEffect } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';

export default function TextEditor() {
  const { theme } = useTheme();
  const { t } = useI18n();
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
      const confirmNew = window.confirm(t('textEditor.confirmNew'));
      if (!confirmNew) return;
    }

    setContent('');
    setFilename('untitled.txt');
    setIsModified(false);
  };

  const handleOpen = () => {
    if (isModified) {
      const confirmOpen = window.confirm(t('textEditor.confirmOpen'));
      if (!confirmOpen) return;
    }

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

    reader.onerror = () => {
      alert(
        t('textEditor.readError', {
          error: reader.error?.message || t('textEditor.unknownError'),
        }),
      );
    };

    reader.readAsText(file);

    // Reset input value to allow reopening the same file
    e.target.value = '';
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
      alert(t('textEditor.saveError', { error: error.message }));
    }
  };

  const handleClear = () => {
    if (content.length === 0) return;

    const confirmClear = window.confirm(t('textEditor.confirmClear'));
    if (confirmClear) {
      setContent('');
      setIsModified(true);
    }
  };

  // Handle keyboard shortcuts
  const handleKeyDown = (e) => {
    // Ctrl+S / Cmd+S - Save
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      handleSave();
    }

    // Ctrl+N / Cmd+N - New (only if not in input field to avoid blocking browser default in URL bar)
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key === 'n' &&
      e.target.tagName === 'TEXTAREA'
    ) {
      e.preventDefault();
      handleNew();
    }

    // Ctrl+O / Cmd+O - Open (only in textarea to avoid blocking browser default)
    if (
      (e.ctrlKey || e.metaKey) &&
      e.key === 'o' &&
      e.target.tagName === 'TEXTAREA'
    ) {
      e.preventDefault();
      handleOpen();
    }
  };

  return (
    <div
      className={`flex h-full flex-col ${appTheme.bg}`}
      onKeyDown={handleKeyDown}
    >
      {/* Toolbar */}
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 ${appTheme.toolbar}`}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleNew}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title={t('textEditor.newTitle')}
          >
            {t('textEditor.new')}
          </button>

          <button
            type="button"
            onClick={handleOpen}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title={t('textEditor.openTitle')}
          >
            {t('textEditor.open')}
          </button>

          <button
            type="button"
            onClick={handleSave}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title={t('textEditor.saveTitle')}
          >
            {t('textEditor.save')}
          </button>

          <div className={`mx-2 h-6 w-px border-s ${theme.window.border}`} />

          <button
            type="button"
            onClick={handleClear}
            disabled={content.length === 0}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${appTheme.toolbarButton}`}
            title={t('textEditor.clearTitle')}
          >
            {t('textEditor.clear')}
          </button>
        </div>

        <div
          className={`flex items-center gap-3 text-xs ${appTheme.text_subtle}`}
        >
          <span dir="auto" className="font-mono">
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
          placeholder={t('textEditor.placeholder')}
          spellCheck="true"
          className={`h-full w-full resize-none border-0 p-4 font-mono text-sm leading-relaxed placeholder-gray-400 focus:outline-none ${appTheme.bg} ${appTheme.text}`}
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
          <span className="font-mono">
            {t('textEditor.lines', { count: lineCount })}
          </span>
          <span className="font-mono">
            {t('textEditor.words', { count: wordCount })}
          </span>
          <span className="font-mono">
            {t('textEditor.characters', { count: charCount })}
          </span>
        </div>

        <span className={`text-xs ${appTheme.text_subtle}`}>
          {t('textEditor.subtitle')}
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

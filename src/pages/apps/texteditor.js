// src/pages/apps/texteditor.js

import { useState, useRef, useEffect } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';

const TEXT_MIME_PREFIX = 'text/';
const TEXT_EXTENSIONS =
  /\.(txt|md|json|js|jsx|ts|tsx|css|html|xml|log|csv|yml|yaml)$/i;

const EXTENSION_MIME_MAP = {
  txt: 'text/plain',
  md: 'text/markdown',
  json: 'application/json',
  js: 'text/javascript',
  jsx: 'text/javascript',
  ts: 'text/plain',
  tsx: 'text/plain',
  css: 'text/css',
  html: 'text/html',
  xml: 'application/xml',
  csv: 'text/csv',
  yml: 'text/plain',
  yaml: 'text/plain',
  log: 'text/plain',
};

function inferMimeType(name) {
  const ext = String(name || '')
    .split('.')
    .pop()
    ?.toLowerCase();
  return EXTENSION_MIME_MAP[ext] || 'text/plain';
}

function isTextFile(file) {
  if (!file) return false;
  if (
    typeof file.mimeType === 'string' &&
    (file.mimeType.startsWith(TEXT_MIME_PREFIX) ||
      file.mimeType === 'application/json')
  ) {
    return true;
  }
  return typeof file.name === 'string' && TEXT_EXTENSIONS.test(file.name);
}

export default function TextEditor() {
  const { theme } = useTheme();
  const { t } = useI18n();
  const appTheme = theme.app;

  const [content, setContent] = useState('');
  const [filename, setFilename] = useState('untitled.txt');
  const [activeFileId, setActiveFileId] = useState(null);
  const [activeMimeType, setActiveMimeType] = useState(null);
  const [isModified, setIsModified] = useState(false);
  const [charCount, setCharCount] = useState(0);
  const [wordCount, setWordCount] = useState(0);
  const [lineCount, setLineCount] = useState(1);

  // In-app feedback instead of blocking browser alert()/confirm() dialogs.
  const [banner, setBanner] = useState(null); // { type: 'error' | 'success', message }
  const [confirmState, setConfirmState] = useState(null); // { message, onConfirm }

  // OrbitOS Files modal state.
  const [showFilesModal, setShowFilesModal] = useState(false);
  const [workspaceFiles, setWorkspaceFiles] = useState([]);
  const [filesLoading, setFilesLoading] = useState(false);
  const [isSavingRemote, setIsSavingRemote] = useState(false);

  const fileInputRef = useRef(null);
  const cancelConfirmRef = useRef(null);

  const showMessage = (message, type = 'info') => {
    setBanner({ message, type });
  };

  const requestConfirm = (message, onConfirm) => {
    setConfirmState({ message, onConfirm });
  };

  useEffect(() => {
    if (confirmState) {
      cancelConfirmRef.current?.focus();
    }
  }, [confirmState]);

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

  const resetToNew = () => {
    setContent('');
    setFilename('untitled.txt');
    setActiveFileId(null);
    setActiveMimeType(null);
    setIsModified(false);
    setBanner(null);
  };

  const handleNew = () => {
    if (isModified) {
      requestConfirm(t('textEditor.confirmNew'), resetToNew);
      return;
    }
    resetToNew();
  };

  const handleOpen = () => {
    if (isModified) {
      requestConfirm(t('textEditor.confirmOpen'), () =>
        fileInputRef.current?.click(),
      );
      return;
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
      setActiveFileId(null);
      setActiveMimeType(file.type || inferMimeType(file.name));
      setIsModified(false);
      setBanner(null);
    };

    reader.onerror = () => {
      showMessage(
        t('textEditor.readError', {
          error: reader.error?.message || t('textEditor.unknownError'),
        }),
        'error',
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
      setBanner(null);
    } catch (error) {
      showMessage(t('textEditor.saveError', { error: error.message }), 'error');
    }
  };

  const loadWorkspaceFiles = async () => {
    setFilesLoading(true);
    try {
      const res = await fetch('/api/files?meta=1');
      if (res.status === 401) {
        setWorkspaceFiles([]);
        showMessage(t('textEditor.filesUnauthorized'), 'error');
        return;
      }
      if (!res.ok) {
        throw new Error(t('textEditor.filesLoadError'));
      }
      const data = await res.json();
      const files = Array.isArray(data?.files) ? data.files : [];
      setWorkspaceFiles(files.filter(isTextFile));
    } catch (error) {
      showMessage(error.message || t('textEditor.filesLoadError'), 'error');
    } finally {
      setFilesLoading(false);
    }
  };

  const openWorkspaceModal = () => {
    setShowFilesModal(true);
    loadWorkspaceFiles();
  };

  const handleOpenFromFiles = () => {
    if (isModified) {
      requestConfirm(t('textEditor.confirmOpen'), openWorkspaceModal);
      return;
    }
    openWorkspaceModal();
  };

  const handleSelectWorkspaceFile = async (file) => {
    const fileId = file._id || file.id;
    try {
      let text = '';
      if (fileId) {
        const res = await fetch(`/api/files/${encodeURIComponent(fileId)}`);
        if (res.status === 401) {
          showMessage(t('textEditor.filesUnauthorized'), 'error');
          return;
        }
        if (!res.ok) {
          throw new Error(t('textEditor.filesLoadError'));
        }
        text = await res.text();
      } else if (typeof file.content === 'string') {
        text = file.content;
      }
      setContent(text);
      setFilename(file.name || 'untitled.txt');
      setActiveFileId(fileId || null);
      setActiveMimeType(file.mimeType || inferMimeType(file.name));
      setIsModified(false);
      setShowFilesModal(false);
      setBanner(null);
    } catch (error) {
      showMessage(error.message || t('textEditor.filesLoadError'), 'error');
    }
  };

  const handleSaveToFiles = async () => {
    if (isSavingRemote) return;
    setIsSavingRemote(true);
    try {
      const mimeType = activeMimeType || inferMimeType(filename);
      const payload = {
        name: filename,
        content,
        mimeType,
      };
      if (activeFileId) {
        payload.id = activeFileId;
      }
      const res = await fetch('/api/files', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.status === 401) {
        showMessage(t('textEditor.filesUnauthorized'), 'error');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || t('textEditor.unknownError'));
      }
      const savedFile = data?.file;
      if (savedFile?._id || savedFile?.id) {
        setActiveFileId(savedFile._id || savedFile.id);
      }
      setActiveMimeType(savedFile?.mimeType || mimeType);
      setIsModified(false);
      showMessage(t('textEditor.savedToFiles', { name: filename }), 'success');
    } catch (error) {
      showMessage(
        t('textEditor.saveError', {
          error: error.message || t('textEditor.unknownError'),
        }),
        'error',
      );
    } finally {
      setIsSavingRemote(false);
    }
  };

  const handleClear = () => {
    if (content.length === 0) return;

    requestConfirm(t('textEditor.confirmClear'), () => {
      setContent('');
      setIsModified(true);
    });
  };

  // Handle keyboard shortcuts
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (confirmState) {
        e.preventDefault();
        setConfirmState(null);
        return;
      }
      if (showFilesModal) {
        e.preventDefault();
        setShowFilesModal(false);
        return;
      }
    }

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
      className={`relative flex h-full flex-col ${appTheme.bg}`}
      onKeyDown={handleKeyDown}
    >
      {/* Toolbar */}
      <div
        className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 ${appTheme.toolbar}`}
      >
        <div className="flex flex-wrap items-center gap-2">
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
            onClick={handleOpenFromFiles}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title={t('textEditor.openFromFilesTitle')}
          >
            {t('textEditor.openFromFiles')}
          </button>

          <button
            type="button"
            onClick={handleSave}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors ${appTheme.toolbarButton}`}
            title={t('textEditor.saveTitle')}
          >
            {t('textEditor.save')}
          </button>

          <button
            type="button"
            onClick={handleSaveToFiles}
            disabled={isSavingRemote}
            className={`rounded px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${appTheme.toolbarButton}`}
            title={t('textEditor.saveToFilesTitle')}
          >
            {t('textEditor.saveToFiles')}
          </button>

          <div className={`mx-2 h-6 w-px border-l ${theme.window.border}`} />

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
          <span className="font-mono">
            {filename}
            {isModified && ' •'}
          </span>
        </div>
      </div>

      {/* Inline status / error banner */}
      {banner && (
        <div
          role={banner.type === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between gap-2 border-b px-4 py-2 text-xs ${theme.window.border} ${
            banner.type === 'error'
              ? 'bg-red-500/15 text-red-400'
              : 'bg-green-500/15 text-green-400'
          }`}
        >
          <span>{banner.message}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="rounded px-2 py-0.5 hover:bg-white/10"
            aria-label={t('textEditor.dismiss')}
          >
            {t('textEditor.dismiss')}
          </button>
        </div>
      )}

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

      {/* In-app confirmation dialog */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="text-editor-confirm-title"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            className={`w-full max-w-sm rounded-lg border p-4 shadow-xl ${appTheme.bg} ${appTheme.text} ${theme.window.border}`}
          >
            <h2
              id="text-editor-confirm-title"
              className="mb-2 text-sm font-semibold"
            >
              {t('textEditor.confirmTitle')}
            </h2>
            <p className={`mb-4 text-sm ${appTheme.text_subtle}`}>
              {confirmState.message}
            </p>
            <div className="flex justify-end gap-2">
              <button
                ref={cancelConfirmRef}
                type="button"
                onClick={() => setConfirmState(null)}
                className={`rounded px-3 py-1.5 text-sm ${appTheme.toolbarButton}`}
              >
                {t('textEditor.cancel')}
              </button>
              <button
                type="button"
                onClick={() => {
                  const action = confirmState.onConfirm;
                  setConfirmState(null);
                  action();
                }}
                className="rounded bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
              >
                {t('textEditor.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OrbitOS Files picker modal */}
      {showFilesModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="text-editor-files-title"
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/50 p-4"
        >
          <div
            className={`flex max-h-[80%] w-full max-w-md flex-col rounded-lg border p-4 shadow-xl ${appTheme.bg} ${appTheme.text} ${theme.window.border}`}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2
                id="text-editor-files-title"
                className="text-sm font-semibold"
              >
                {t('textEditor.filesModalTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setShowFilesModal(false)}
                className={`rounded px-2 py-1 text-xs ${appTheme.toolbarButton}`}
              >
                {t('textEditor.cancel')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {filesLoading ? (
                <p className={`py-4 text-sm ${appTheme.text_subtle}`}>
                  {t('textEditor.loadingFiles')}
                </p>
              ) : workspaceFiles.length === 0 ? (
                <p className={`py-4 text-sm ${appTheme.text_subtle}`}>
                  {t('textEditor.noFiles')}
                </p>
              ) : (
                <ul className="space-y-1">
                  {workspaceFiles.map((file) => (
                    <li key={file._id || file.id || file.name}>
                      <button
                        type="button"
                        onClick={() => handleSelectWorkspaceFile(file)}
                        className={`flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm ${appTheme.toolbarButton}`}
                      >
                        <span className="truncate font-mono">{file.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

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

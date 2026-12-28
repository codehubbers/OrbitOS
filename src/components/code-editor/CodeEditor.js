import { useEffect, useState } from 'react';
import MonacoEditor from './MonacoEditor';
import { useAuth } from '@/context/AuthContext';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { useCodeEditor } from './CodeEditorProvider';
import { listTextFiles } from './files';

export default function CodeEditor() {
  const { t } = useI18n();
  const { theme } = useTheme();
  const { user } = useAuth();
  const {
    file,
    dirty,
    loading,
    saving,
    error,
    storageWarning,
    recoveryFailed,
    restore,
    discardRecovery,
    reconcileWriteAccess,
    focusRequest,
    openFile,
    changeText,
    save,
  } = useCodeEditor();
  const userId = user?.id;
  const [fileList, setFileList] = useState(null);
  const [refresh, setRefresh] = useState(0);
  const [copyStatus, setCopyStatus] = useState(null);

  useEffect(() => {
    if (!userId) return;
    const controller = new AbortController();
    setFileList(null);
    listTextFiles(controller.signal).then(
      (files) => {
        if (!controller.signal.aborted) {
          setFileList({ userId, files });
          reconcileWriteAccess(files);
        }
      },
      (reason) => {
        if (controller.signal.aborted) return;
        const error =
          reason.status === 401 ? 'codeEditor.signIn' : 'codeEditor.listError';
        setFileList({ userId, error });
      },
    );
    return () => controller.abort();
  }, [userId, refresh, reconcileWriteAccess]);

  function handleSaveShortcut(event) {
    if (
      (event.ctrlKey || event.metaKey) &&
      !event.shiftKey &&
      !event.altKey &&
      event.key.toLowerCase() === 's'
    ) {
      event.preventDefault();
      event.stopPropagation();
      if (!event.repeat) save();
    }
  }

  async function copyDraft() {
    try {
      await navigator.clipboard.writeText(file.text);
      setCopyStatus({ id: file.id, message: 'codeEditor.copied' });
    } catch {
      setCopyStatus({ id: file.id, message: 'codeEditor.copyError' });
    }
  }

  const list = fileList?.userId === userId ? fileList?.files : null;
  const listError = fileList?.userId === userId ? fileList?.error : null;
  const readOnly = !file?.canWrite || loading;
  const buttonClass =
    'rounded px-2.5 py-1 text-sm disabled:opacity-50 ' + theme.app.button;

  return (
    <div
      className={'flex h-full ' + theme.app.bg + ' ' + theme.app.text}
      onKeyDownCapture={handleSaveShortcut}
    >
      <aside
        aria-label={t('codeEditor.myFiles')}
        className={
          'flex w-2/5 max-w-40 shrink-0 flex-col border-r ' + theme.app.border
        }
      >
        <div
          className={
            'flex flex-wrap items-center justify-between gap-1 border-b p-2 ' +
            theme.app.border
          }
        >
          <h2 className="text-sm font-semibold">{t('codeEditor.myFiles')}</h2>
          <button
            type="button"
            aria-label={t('codeEditor.refreshFiles')}
            title={t('codeEditor.refreshFiles')}
            className={buttonClass}
            disabled={!userId}
            onClick={() => setRefresh((previous) => previous + 1)}
          >
            <span aria-hidden="true">↻</span>
          </button>
        </div>
        {!userId || listError ? (
          <p role="status" className="p-2 text-sm">
            {t(listError ?? 'codeEditor.signIn')}
          </p>
        ) : !list ? (
          <p role="status" className="p-2 text-sm">
            {t('codeEditor.loadingFiles')}
          </p>
        ) : list.length === 0 ? (
          <p className="p-2 text-sm">{t('codeEditor.noFiles')}</p>
        ) : (
          <ul className="min-h-0 overflow-auto p-1">
            {list.map((entry) => (
              <li key={entry._id}>
                <button
                  type="button"
                  title={entry.name}
                  aria-current={file?.id === entry._id ? 'true' : undefined}
                  className={
                    'block w-full truncate rounded px-2 py-1 text-left text-sm ' +
                    (file?.id === entry._id
                      ? theme.app.button
                      : theme.app.button_subtle_hover)
                  }
                  onClick={() => {
                    setCopyStatus(null);
                    void openFile(entry);
                  }}
                >
                  {entry.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <section
        className="flex min-w-0 flex-1 flex-col"
        aria-label={t('apps.code-editor')}
      >
        <div
          className={
            'flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ' +
            theme.app.border
          }
        >
          <div className="min-w-0">
            <h2 title={file?.name} className="truncate text-sm font-semibold">
              {file?.name ?? t('apps.code-editor')}
            </h2>
            {dirty && (
              <span className={'text-xs ' + theme.app.text_subtle}>
                {t('codeEditor.unsaved')}
              </span>
            )}
            {file && !file.canWrite && (
              <span className={'ml-2 text-xs ' + theme.app.text_subtle}>
                {t('codeEditor.readOnly')}
              </span>
            )}
          </div>
          {file && dirty && !file.canWrite && (
            <button type="button" className={buttonClass} onClick={copyDraft}>
              {t('codeEditor.copyDraft')}
            </button>
          )}
          <button
            type="button"
            className={buttonClass}
            disabled={readOnly || !dirty || saving}
            onClick={save}
          >
            {t(saving ? 'codeEditor.saving' : 'codeEditor.save')}
          </button>
        </div>
        {loading && (
          <p role="status" className="px-3 py-1 text-sm">
            {t('codeEditor.loadingFile')}
          </p>
        )}
        {error && (
          <p role="alert" className="px-3 py-1 text-sm">
            {t(error)}
          </p>
        )}
        {recoveryFailed && (
          <div className="flex flex-wrap gap-2 px-3 py-1">
            <button type="button" className={buttonClass} onClick={restore}>
              {t('codeEditor.retryDraft')}
            </button>
            <button
              type="button"
              className={buttonClass}
              onClick={discardRecovery}
            >
              {t('codeEditor.discardUnavailableDraft')}
            </button>
          </div>
        )}
        {storageWarning && (
          <p role="status" className="px-3 py-1 text-sm">
            {t('codeEditor.storageWarning')}
          </p>
        )}
        {copyStatus && copyStatus.id === file?.id && (
          <p role="status" className="px-3 py-1 text-sm">
            {t(copyStatus.message)}
          </p>
        )}
        {file?.conflictBase !== undefined && (
          <p className="px-3 py-1 text-sm">{t('codeEditor.serverChanged')}</p>
        )}
        <div className="min-h-0 flex-1">
          <MonacoEditor
            file={file}
            readOnly={readOnly}
            focusRequest={focusRequest}
            onChange={changeText}
          />
          {!file && !loading && (
            <p className={'p-3 text-sm ' + theme.app.text_subtle}>
              {t('codeEditor.chooseFile')}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}

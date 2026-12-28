import { useEffect, useRef } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';

export default function CodeEditorDialog({
  file,
  isLeaving,
  saving,
  error,
  onConfirm,
  onDiscard,
  onCancel,
}) {
  const { t } = useI18n();
  const { theme } = useTheme();
  const dialog = useRef(null);
  const overwrite = file.conflictBase !== undefined && file.canWrite;

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby="code-editor-dialog-title"
      aria-describedby="code-editor-dialog-description"
      className={
        'm-auto w-full max-w-sm rounded-lg border p-5 shadow-xl backdrop:bg-black/50 ' +
        theme.app.bg +
        ' ' +
        theme.app.text +
        ' ' +
        theme.app.border
      }
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onConfirm();
        }}
      >
        <h2 id="code-editor-dialog-title" className="text-base font-semibold">
          {t(overwrite ? 'codeEditor.overwriteTitle' : 'codeEditor.unsaved')}
        </h2>
        <p id="code-editor-dialog-description" className="break-words text-sm">
          {t(
            overwrite
              ? 'codeEditor.overwriteDescription'
              : file.canWrite
                ? 'codeEditor.saveChanges'
                : 'codeEditor.discardDraft',
            { name: file.name },
          )}
        </p>
        {error && (
          <p role="alert" className="text-sm">
            {t(error)}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 text-sm">
          <button
            type="button"
            className={'rounded px-3 py-1.5 ' + theme.app.button}
            onClick={onCancel}
          >
            {t('codeEditor.cancel')}
          </button>
          {isLeaving && (
            <button
              type="button"
              className={
                'rounded px-3 py-1.5 disabled:opacity-50 ' + theme.app.button
              }
              disabled={saving}
              onClick={onDiscard}
            >
              {t('codeEditor.dontSave')}
            </button>
          )}
          {file.canWrite && (
            <button
              type="submit"
              className={
                'rounded px-3 py-1.5 disabled:opacity-50 ' + theme.app.button
              }
              disabled={saving}
            >
              {t(
                saving
                  ? 'codeEditor.saving'
                  : overwrite
                    ? 'codeEditor.overwrite'
                    : 'codeEditor.save',
              )}
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

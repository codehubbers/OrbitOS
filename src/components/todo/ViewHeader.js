// Heading of the selected To-Do view (#92). For the user's own lists it also
// renames the list and deletes it (after asking, since its tasks go too).
import { useEffect, useRef, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { LIST_NAME_MAX_LENGTH } from '@/lib/tasks';

/**
 * @param {object} props
 * @param {string} props.titleId - id for aria-labelledby
 * @param {string} props.title
 * @param {string} props.subtitle
 * @param {object|null} props.list - the selected custom list, if any
 * @param {object} props.theme - theme.app classes
 * @param {(name: string) => void} props.onRename
 * @param {() => void} props.onDelete
 */
export default function ViewHeader({
  titleId,
  title,
  subtitle,
  list,
  theme,
  onRename,
  onDelete,
}) {
  const { t } = useI18n();
  const [mode, setMode] = useState(null); // null | 'rename' | 'delete'
  const [name, setName] = useState('');
  const [shownFor, setShownFor] = useState(list?._id);
  // Switching lists closes an open rename or delete prompt.
  if (shownFor !== list?._id) {
    setShownFor(list?._id);
    setMode(null);
  }

  const headingRef = useRef(null);
  const renameRef = useRef(null);
  const deleteRef = useRef(null);
  const focusAfterClose = useRef(null);
  // Closing a prompt hands focus back to where it makes sense, instead of
  // dropping it on the page when the prompt's controls unmount.
  useEffect(() => {
    if (mode !== null || !focusAfterClose.current) return;
    focusAfterClose.current.current?.focus();
    focusAfterClose.current = null;
  }, [mode]);
  const close = (focusRef) => {
    focusAfterClose.current = focusRef;
    setMode(null);
  };

  const subtle = theme.button_subtle_hover || '';
  const button = `rounded-md px-2.5 py-1 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500`;

  const submitRename = (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed && trimmed !== list.name) onRename(trimmed);
    close(renameRef);
  };

  return (
    <header className="flex flex-wrap items-end justify-between gap-3 px-6 pb-3 pt-5">
      <div className="min-w-0">
        {mode === 'rename' && (
          <form onSubmit={submitRename} className="flex items-center gap-2">
            <label htmlFor={`${titleId}-rename`} className="sr-only">
              {t('todo.renameList')}
            </label>
            <input
              id={`${titleId}-rename`}
              autoFocus
              value={name}
              maxLength={LIST_NAME_MAX_LENGTH}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && close(renameRef)}
              className={`rounded-md border px-2 py-1 text-xl font-semibold ${theme.input || ''}`}
            />
            <button type="submit" className={`${button} ${subtle}`}>
              {t('todo.save')}
            </button>
          </form>
        )}
        {/* Stays mounted while renaming: the section is labelled by it. */}
        <h2
          id={titleId}
          ref={headingRef}
          tabIndex={-1}
          className={
            mode === 'rename'
              ? 'sr-only'
              : 'truncate text-2xl font-semibold tracking-tight outline-none'
          }
        >
          {title}
        </h2>
        <p className={`mt-0.5 text-sm ${theme.text_subtle || ''}`}>
          {subtitle}
        </p>
      </div>

      {list && mode === null && (
        <div className="flex gap-1">
          <button
            type="button"
            ref={renameRef}
            onClick={() => {
              setName(list.name);
              setMode('rename');
            }}
            className={`${button} ${subtle}`}
          >
            {t('todo.renameList')}
          </button>
          <button
            type="button"
            ref={deleteRef}
            onClick={() => setMode('delete')}
            className={`${button} text-rose-600 hover:bg-rose-500/10`}
          >
            {t('todo.deleteList')}
          </button>
        </div>
      )}

      {list && mode === 'delete' && (
        <div
          role="alertdialog"
          aria-label={t('todo.deleteList')}
          className="flex flex-wrap items-center gap-2 text-sm"
        >
          <span>{t('todo.deleteListConfirm', { name: list.name })}</span>
          <button
            type="button"
            autoFocus
            onClick={() => close(deleteRef)}
            className={`${button} ${subtle}`}
          >
            {t('todo.cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              // The list goes away, so focus the heading of the view shown next.
              close(headingRef);
              onDelete();
            }}
            className={`${button} bg-rose-600 font-medium text-white hover:bg-rose-700`}
          >
            {t('todo.delete')}
          </button>
        </div>
      )}
    </header>
  );
}

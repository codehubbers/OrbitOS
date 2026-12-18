// The To-Do app's sidebar (#92): Inbox, Today, the user's own lists with
// their open-task counts, and a field to add a list.
import { useId, useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { LIST_NAME_MAX_LENGTH } from '@/lib/tasks';
import { VIEW_INBOX, VIEW_TODAY, isTempId } from '@/lib/todo';

const ICONS = {
  [VIEW_INBOX]: (
    <path
      d="M3 10.5h3.5l1.5 2h4l1.5-2H17M5.2 4h9.6L17 10.5V16H3v-5.5z"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
    />
  ),
  [VIEW_TODAY]: (
    <>
      <rect
        x="3"
        y="4.5"
        width="14"
        height="12"
        rx="2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.6"
      />
      <path
        d="M3 8.5h14M7 3v3M13 3v3"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </>
  ),
  list: <circle cx="10" cy="10" r="3.2" fill="currentColor" />,
};

function ViewButton({
  icon,
  label,
  count,
  selected,
  disabled,
  theme,
  onSelect,
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onSelect}
        disabled={disabled}
        aria-current={selected ? 'page' : undefined}
        className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-start text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 disabled:opacity-50 ${
          selected
            ? `${theme.toolbar_button_active || ''} font-medium`
            : theme.toolbarButton || ''
        }`}
      >
        <svg
          viewBox="0 0 20 20"
          aria-hidden="true"
          className="h-4 w-4 shrink-0"
        >
          {icon}
        </svg>
        <span className="min-w-0 flex-1 truncate">{label}</span>
        {count > 0 && (
          <span className="text-xs tabular-nums opacity-70">{count}</span>
        )}
      </button>
    </li>
  );
}

/**
 * @param {object} props
 * @param {string} props.view - selected view
 * @param {object[]} props.lists
 * @param {Record<string, number>} props.counts - open tasks per view
 * @param {object} props.theme - theme.app classes
 * @param {(view: string) => void} props.onSelect
 * @param {(name: string) => void} props.onAddList
 */
export default function TodoSidebar({
  view,
  lists,
  counts,
  theme,
  onSelect,
  onAddList,
}) {
  const { t } = useI18n();
  const inputId = useId();
  const [name, setName] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) return;
    setName('');
    onAddList(trimmed);
  };

  const renderView = (key, label, icon, disabled = false) => (
    <ViewButton
      key={key}
      icon={icon}
      label={label}
      count={counts[key] || 0}
      selected={view === key}
      disabled={disabled}
      theme={theme}
      onSelect={() => onSelect(key)}
    />
  );

  return (
    <nav
      aria-label={t('todo.navLabel')}
      className={`flex w-52 shrink-0 flex-col border-e ${theme.toolbar || ''}`}
    >
      <ul className="space-y-0.5 p-2">
        {renderView(VIEW_INBOX, t('todo.inbox'), ICONS[VIEW_INBOX])}
        {renderView(VIEW_TODAY, t('todo.today'), ICONS[VIEW_TODAY])}
      </ul>
      <h3
        className={`px-4 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-wider ${theme.text_subtle || ''}`}
      >
        {t('todo.lists')}
      </h3>
      <ul className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-2">
        {lists.map((list) =>
          renderView(
            String(list._id),
            list.name,
            ICONS.list,
            isTempId(list._id),
          ),
        )}
      </ul>
      <form onSubmit={submit} className="p-2">
        <label htmlFor={inputId} className="sr-only">
          {t('todo.newList')}
        </label>
        <input
          id={inputId}
          value={name}
          maxLength={LIST_NAME_MAX_LENGTH}
          onChange={(e) => setName(e.target.value)}
          placeholder={t('todo.newListPlaceholder')}
          className={`w-full rounded-md border px-2.5 py-1.5 text-sm ${theme.input || ''}`}
        />
      </form>
    </nav>
  );
}

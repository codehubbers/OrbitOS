import { useId, useRef, useState } from 'react';
import { Columns2 } from 'lucide-react';
import { useI18n } from '@/context/I18nContext';

export default function SnapLayoutPicker({ theme, candidates, onSnap }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const [side, setSide] = useState('left');
  const [companion, setCompanion] = useState('');
  const trigger = useRef(null);
  const id = useId();
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };

  return (
    <div
      className="relative"
      onMouseDown={(event) => event.stopPropagation()}
      onDoubleClick={(event) => event.stopPropagation()}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(event) => {
        if (open && event.key === 'Escape') {
          event.stopPropagation();
          close();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-label={t('windowLayouts.snap')}
        title={t('windowLayouts.snap')}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => {
          setCompanion('');
          setOpen((value) => !value);
        }}
        className="rounded p-1 focus-visible:ring-2 focus-visible:ring-blue-400"
      >
        <Columns2 aria-hidden="true" size={14} />
      </button>
      {open && (
        <form
          id={id}
          aria-label={t('windowLayouts.snap')}
          className={`absolute right-0 top-full z-50 grid w-48 max-w-[85vw] gap-2 rounded border p-2 text-sm shadow-lg ${theme.app.dropdown_bg} ${theme.app.text} ${theme.app.border}`}
          onSubmit={(event) => {
            event.preventDefault();
            onSnap(side, companion);
            close();
          }}
        >
          <label className="grid gap-1">
            {t('windowLayouts.side')}
            <select
              value={side}
              onChange={(event) => setSide(event.target.value)}
              className={`rounded border ${theme.app.dropdown_bg}`}
            >
              <option value="left">{t('windowLayouts.left')}</option>
              <option value="right">{t('windowLayouts.right')}</option>
            </select>
          </label>
          {candidates.length > 0 && (
            <label className="grid gap-1">
              {t('windowLayouts.other')}
              <select
                value={companion}
                onChange={(event) => setCompanion(event.target.value)}
                className={`rounded border ${theme.app.dropdown_bg}`}
              >
                <option value="">{t('windowLayouts.none')}</option>
                {candidates.map((app) => (
                  <option key={app.id} value={app.id}>
                    {app.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <button
            type="submit"
            className="rounded px-2 py-1 hover:bg-gray-500/20 focus-visible:ring-2 focus-visible:ring-blue-400"
          >
            {t('windowLayouts.apply')}
          </button>
        </form>
      )}
    </div>
  );
}

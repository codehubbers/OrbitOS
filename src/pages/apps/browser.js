import { useState } from 'react';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';
import { isFrameBlocked, normalizeUrl } from '@/lib/browserUrl';

// Sites that allow being shown inside OrbitOS.
const QUICK_LINKS = [
  { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Main_Page' },
  {
    label: 'OpenStreetMap',
    url: 'https://www.openstreetmap.org/export/embed.html',
  },
  { label: 'Internet Archive', url: 'https://archive.org/' },
  { label: 'example.com', url: 'https://example.com/' },
];

export default function BrowserApp() {
  const { theme } = useTheme();
  const { t } = useI18n();
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  // History of addresses opened from the address bar or start page.
  // null = start page. Navigation inside the frame can't be tracked because
  // cross-origin pages don't expose their location to us.
  const [history, setHistory] = useState({ entries: [null], index: 0 });
  const [reloadKey, setReloadKey] = useState(0);
  const currentUrl = history.entries[history.index];

  const show = (entries, index) => {
    setError('');
    setInput(entries[index] || '');
    setHistory({ entries, index });
  };

  const open = (href) => {
    if (href === currentUrl) return;
    const entries = [...history.entries.slice(0, history.index + 1), href];
    show(entries, entries.length - 1);
  };

  const go = (value) => {
    const href = normalizeUrl(value);
    if (!href) {
      setError(t('browser.invalidScheme'));
      return;
    }
    open(href);
  };

  const goHome = () => open(null);
  const canBack = history.index > 0;
  const canForward = history.index < history.entries.length - 1;
  const back = () => canBack && show(history.entries, history.index - 1);
  const forward = () => canForward && show(history.entries, history.index + 1);

  const blocked = currentUrl && isFrameBlocked(currentUrl);
  const host = currentUrl ? new URL(currentUrl).hostname : '';

  return (
    <div className={`h-full flex flex-col ${theme.app.bg} ${theme.app.text}`}>
      <form
        className={`flex items-center gap-2 p-2 border-b ${theme.window.header}`}
        onSubmit={(e) => {
          e.preventDefault();
          go(input);
        }}
      >
        <button
          type="button"
          onClick={back}
          disabled={!canBack}
          className={`px-2 py-1 rounded disabled:opacity-40 ${theme.app.button}`}
          aria-label={t('browser.back')}
        >
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            ←
          </span>
        </button>
        <button
          type="button"
          onClick={forward}
          disabled={!canForward}
          className={`px-2 py-1 rounded disabled:opacity-40 ${theme.app.button}`}
          aria-label={t('browser.forward')}
        >
          <span aria-hidden="true" className="inline-block rtl:rotate-180">
            →
          </span>
        </button>
        <button
          type="button"
          onClick={() => setReloadKey((k) => k + 1)}
          disabled={!currentUrl}
          className={`px-2 py-1 rounded disabled:opacity-40 ${theme.app.button}`}
          aria-label={t('browser.reload')}
        >
          ⟳
        </button>
        <button
          type="button"
          onClick={goHome}
          className={`px-3 py-1 rounded ${theme.app.button}`}
          aria-label={t('browser.home')}
        >
          {t('browser.home')}
        </button>
        <input
          type="text"
          dir="ltr"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          className={`flex-1 px-3 py-1 border rounded ${theme.app.input}`}
          placeholder={t('browser.addressPlaceholder')}
          aria-label={t('browser.addressLabel')}
        />
        <button
          type="submit"
          className={`px-3 py-1 rounded ${theme.app.button}`}
        >
          {t('browser.go')}
        </button>
        {currentUrl && (
          <a
            href={currentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className={`px-3 py-1 rounded ${theme.app.button}`}
          >
            {t('browser.openInNewTab')}
          </a>
        )}
      </form>

      {error && (
        <p role="alert" className="px-3 py-2 text-sm text-red-500">
          {error}
        </p>
      )}

      <div className="flex-1 min-h-0">
        {!currentUrl && (
          <div className="h-full flex flex-col items-center justify-center gap-4 p-6 text-center">
            <h2 className="text-xl font-semibold">{t('browser.startPage')}</h2>
            <p className={`max-w-md text-sm ${theme.app.text_subtle}`}>
              {t('browser.startPageDescription')}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {QUICK_LINKS.map((l) => (
                <button
                  key={l.url}
                  type="button"
                  onClick={() => go(l.url)}
                  className={`px-3 py-1 rounded ${theme.app.button}`}
                >
                  {l.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {blocked && (
          <div className="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
            <h2 className="text-lg font-semibold">
              {t('browser.blockedTitle', { host })}
            </h2>
            <p className={`max-w-md text-sm ${theme.app.text_subtle}`}>
              {t('browser.blockedDescription')}
            </p>
            <a
              href={currentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={`px-4 py-2 rounded ${theme.app.button}`}
            >
              {t('browser.openHostInNewTab', { host })}
            </a>
          </div>
        )}

        {currentUrl && !blocked && (
          <iframe
            key={`${currentUrl}#${reloadKey}`}
            src={currentUrl}
            className="w-full h-full border-none"
            title={t('apps.browser')}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"
            referrerPolicy="no-referrer"
          />
        )}
      </div>
    </div>
  );
}

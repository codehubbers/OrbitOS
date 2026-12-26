import { useEffect, useMemo, useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export const MARKDOWN_STORAGE_KEY = 'orbitos_markdown_doc';

const DEFAULT_DOC = `# Welcome to Markdown Studio

Write **bold**, *italic*, or \`inline code\` with live preview.

## Features
- Safe React rendering (no raw HTML injection)
- Live word count & reading time
- Export directly as \`.md\`

> Tip: Switch between **Split**, **Edit**, and **Preview** modes above.

\`\`\`js
console.log('Hello from OrbitOS!');
\`\`\`
`;

function renderInline(text, keyPrefix) {
  const parts = [];
  const regex =
    /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)]+\))/g;
  let lastIndex = 0;
  let match;
  let idx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`${keyPrefix}-b-${idx++}`}>{token.slice(2, -2)}</strong>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={`${keyPrefix}-i-${idx++}`}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`${keyPrefix}-c-${idx++}`}
          className="rounded bg-black/10 px-1 py-0.5 font-mono text-[0.9em] dark:bg-white/10"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('[')) {
      const linkMatch = /^\[([^\]]+)\]\((https?:\/\/[^)]+)\)$/.exec(token);
      if (linkMatch) {
        parts.push(
          <a
            key={`${keyPrefix}-a-${idx++}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-500 underline"
          >
            {linkMatch[1]}
          </a>,
        );
      } else {
        parts.push(token);
      }
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function MarkdownPreview({ source }) {
  const blocks = useMemo(() => {
    const lines = String(source || '').split('\n');
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      if (line.trim().startsWith('```')) {
        const codeLines = [];
        i += 1;
        while (i < lines.length && !lines[i].trim().startsWith('```')) {
          codeLines.push(lines[i]);
          i += 1;
        }
        i += 1;
        out.push(
          <pre
            key={`pre-${i}`}
            className="overflow-x-auto rounded-lg bg-slate-900 p-3 font-mono text-xs text-slate-100"
          >
            <code>{codeLines.join('\n')}</code>
          </pre>,
        );
        continue;
      }

      if (/^###\s+/.test(line)) {
        out.push(
          <h3 key={`h3-${i}`} className="mt-3 text-base font-bold">
            {renderInline(line.replace(/^###\s+/, ''), `h3-${i}`)}
          </h3>,
        );
        i += 1;
        continue;
      }

      if (/^##\s+/.test(line)) {
        out.push(
          <h2 key={`h2-${i}`} className="mt-4 text-lg font-bold">
            {renderInline(line.replace(/^##\s+/, ''), `h2-${i}`)}
          </h2>,
        );
        i += 1;
        continue;
      }

      if (/^#\s+/.test(line)) {
        out.push(
          <h1 key={`h1-${i}`} className="text-2xl font-bold">
            {renderInline(line.replace(/^#\s+/, ''), `h1-${i}`)}
          </h1>,
        );
        i += 1;
        continue;
      }

      if (/^>\s+/.test(line)) {
        out.push(
          <blockquote
            key={`bq-${i}`}
            className="border-l-4 border-blue-500 pl-3 italic opacity-85"
          >
            {renderInline(line.replace(/^>\s+/, ''), `bq-${i}`)}
          </blockquote>,
        );
        i += 1;
        continue;
      }

      if (/^[-*]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
          items.push(
            <li key={`li-${i}`}>
              {renderInline(lines[i].replace(/^[-*]\s+/, ''), `li-${i}`)}
            </li>,
          );
          i += 1;
        }
        out.push(
          <ul key={`ul-${i}`} className="list-disc space-y-1 pl-5">
            {items}
          </ul>,
        );
        continue;
      }

      if (line.trim() === '') {
        i += 1;
        continue;
      }

      out.push(
        <p key={`p-${i}`} className="leading-relaxed">
          {renderInline(line, `p-${i}`)}
        </p>,
      );
      i += 1;
    }

    return out;
  }, [source]);

  return <div className="space-y-2 text-sm">{blocks}</div>;
}

export default function MarkdownApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [source, setSource] = useState(DEFAULT_DOC);
  const [mode, setMode] = useState('split');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(MARKDOWN_STORAGE_KEY);
      if (saved !== null) setSource(saved);
    } catch {
      /* ignore blocked storage */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(MARKDOWN_STORAGE_KEY, source);
    } catch {
      /* ignore blocked storage */
    }
  }, [source, hydrated]);

  const wordCount = useMemo(() => {
    const trimmed = source.trim();
    return trimmed ? trimmed.split(/\s+/).length : 0;
  }, [source]);
  const readingMinutes = Math.max(1, Math.ceil(wordCount / 200));

  const handleDownload = () => {
    try {
      const blob = new Blob([source], { type: 'text/markdown' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'document.md';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch {
      /* ignore */
    }
  };

  return (
    <div
      className={`flex h-full flex-col overflow-hidden ${appTheme.bg} ${appTheme.text}`}
    >
      <div
        className={`flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 ${appTheme.toolbar}`}
      >
        <div role="tablist" aria-label="View mode" className="flex gap-1">
          {[
            { id: 'edit', label: 'Edit' },
            { id: 'split', label: 'Split' },
            { id: 'preview', label: 'Preview' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              onClick={() => setMode(item.id)}
              className={`rounded px-2.5 py-1 text-xs font-medium ${
                mode === item.id
                  ? appTheme.toolbar_button_active || 'bg-blue-600 text-white'
                  : appTheme.toolbarButton
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className={appTheme.text_subtle}>
            {wordCount} words · {readingMinutes} min read
          </span>
          <button
            type="button"
            onClick={handleDownload}
            className={`rounded px-2.5 py-1 font-medium ${appTheme.button}`}
          >
            Export .md
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        {mode !== 'preview' && (
          <textarea
            value={source}
            onChange={(e) => setSource(e.target.value)}
            aria-label="Markdown editor"
            placeholder="Write markdown..."
            className={`h-full min-w-0 flex-1 resize-none border-0 p-4 font-mono text-sm leading-relaxed focus:outline-none ${appTheme.bg} ${appTheme.text} ${
              mode === 'split' ? `border-r ${theme.window?.border || ''}` : ''
            }`}
          />
        )}
        {mode !== 'edit' && (
          <div
            aria-label="Markdown preview"
            className="h-full min-w-0 flex-1 overflow-y-auto p-4"
          >
            <MarkdownPreview source={source} />
          </div>
        )}
      </div>
    </div>
  );
}

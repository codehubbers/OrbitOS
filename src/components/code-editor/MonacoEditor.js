import { useEffect, useRef } from 'react';
import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor/editor';
import 'monaco-editor/features/register.all';
import 'monaco-editor/languages/definitions/javascript/register';
import 'monaco-editor/languages/definitions/typescript/register';
import 'monaco-editor/languages/definitions/css/register';
import 'monaco-editor/languages/definitions/html/register';
import 'monaco-editor/languages/definitions/xml/register';
import 'monaco-editor/languages/definitions/markdown/register';
import 'monaco-editor/languages/features/typescript/register';
import 'monaco-editor/languages/features/json/register';
import 'monaco-editor/languages/features/css/register';
import 'monaco-editor/languages/features/html/register';
import { useI18n } from '@/context/I18nContext';
import { useTheme } from '@/context/ThemeContext';

self.MonacoEnvironment = {
  getWorker(_moduleId, label) {
    switch (label) {
      case 'typescript':
      case 'javascript':
        return new Worker(
          new URL(
            /* webpackChunkName: "monaco-typescript-worker" */
            'monaco-editor/languages/features/typescript/ts.worker.js',
            import.meta.url,
          ),
        );
      case 'json':
        return new Worker(
          new URL(
            /* webpackChunkName: "monaco-json-worker" */
            'monaco-editor/languages/features/json/json.worker.js',
            import.meta.url,
          ),
        );
      case 'css':
        return new Worker(
          new URL(
            /* webpackChunkName: "monaco-css-worker" */
            'monaco-editor/languages/features/css/css.worker.js',
            import.meta.url,
          ),
        );
      case 'html':
        return new Worker(
          new URL(
            /* webpackChunkName: "monaco-html-worker" */
            'monaco-editor/languages/features/html/html.worker.js',
            import.meta.url,
          ),
        );
      default:
        return new Worker(
          new URL(
            /* webpackChunkName: "monaco-editor-worker" */
            'monaco-editor/editor/editor.worker.js',
            import.meta.url,
          ),
        );
    }
  },
};
loader.config({ monaco });

const languages = new Map([
  ['css', 'css'],
  ['htm', 'html'],
  ['html', 'html'],
  ['js', 'javascript'],
  ['jsx', 'javascript'],
  ['json', 'json'],
  ['md', 'markdown'],
  ['markdown', 'markdown'],
  ['ts', 'typescript'],
  ['tsx', 'typescript'],
  ['xml', 'xml'],
]);

const themes = {
  light: 'vs',
  solarized: 'vs',
  dark: 'vs-dark',
  nord: 'vs-dark',
  dracula: 'vs-dark',
  highContrast: 'hc-black',
};

export default function MonacoEditor({
  file,
  readOnly,
  focusRequest,
  onChange,
}) {
  const { t } = useI18n();
  const { currentTheme } = useTheme();
  const editor = useRef(null);

  useEffect(() => {
    editor.current?.focus();
  }, [focusRequest]);

  if (!file) return null;

  return (
    <Editor
      key={file.id}
      height="100%"
      language={
        languages.get(file.name.split('.').pop().toLowerCase()) ?? 'plaintext'
      }
      theme={themes[currentTheme] ?? 'vs'}
      value={file.text}
      onChange={(value) => onChange(value ?? '')}
      onMount={(instance) => {
        editor.current = instance;
        instance.focus();
      }}
      options={{
        ariaLabel: t('codeEditor.contents'),
        automaticLayout: true,
        links: false,
        minimap: { enabled: false },
        readOnly,
        scrollBeyondLastLine: false,
      }}
    />
  );
}

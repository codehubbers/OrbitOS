import dynamic from 'next/dynamic';
import { useI18n } from '@/context/I18nContext';

function EditorLoading() {
  const { t } = useI18n();
  return (
    <p role="status" className="p-3 text-sm">
      {t('codeEditor.loadingEditor')}
    </p>
  );
}

export default dynamic(
  () =>
    import(
      /* webpackChunkName: "monaco-editor" */ '@/components/code-editor/CodeEditor'
    ),
  { ssr: false, loading: EditorLoading },
);

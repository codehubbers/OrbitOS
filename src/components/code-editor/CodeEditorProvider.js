import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { useLock } from '@/context/LockContext';
import codeEditorApp from '@/system/apps/CodeEditorApp';
import CodeEditorDialog from './CodeEditorDialog';
import { isDirty, readDraft, storeDraft } from './draftStorage';
import {
  canWriteFile,
  FileRequestError,
  isCodeFile,
  listTextFiles,
  readTextFile,
  writeTextFile,
} from './files';

const CodeEditorContext = createContext(null);
const OpenCodeFileContext = createContext(null);

function errorMessage(error, saving) {
  switch (error.status) {
    case 401:
      return 'codeEditor.signIn';
    case 403:
    case 404:
      return saving ? 'codeEditor.saveDenied' : 'codeEditor.fileUnavailable';
    case 413:
      return 'codeEditor.fileTooLarge';
    case 415:
      return 'codeEditor.notText';
    default:
      return saving ? 'codeEditor.saveError' : 'codeEditor.openError';
  }
}

export function CodeEditorProvider({ children }) {
  const { state, dispatch, registerCloseHandler } = useApp();
  const { user } = useAuth();
  const { locked } = useLock();
  const userId = user?.id;
  const isOpen = state.openApps.some((app) => app.id === codeEditorApp.id);
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [storageWarning, setStorageWarning] = useState(false);
  const [recoveryFailed, setRecoveryFailed] = useState(false);
  const [focusRequest, setFocusRequest] = useState(0);
  const [confirmation, setConfirmation] = useState(null);

  const currentUser = useRef(userId);
  const currentFile = useRef(null);
  const currentLoad = useRef(null);
  const currentSave = useRef(null);
  const selection = useRef(null);
  const restoring = useRef(null);
  const pending = useRef(null);

  const showConfirmation = useCallback((next) => {
    pending.current = next;
    setConfirmation(next);
  }, []);

  const setDocument = useCallback(
    (next) => {
      currentFile.current = next;
      setFile(next);
      if (!userId) return;
      try {
        storeDraft(userId, next, Boolean(currentSave.current));
        setStorageWarning(false);
      } catch {
        setStorageWarning(true);
      }
    },
    [userId],
  );

  const cancelRequests = useCallback(() => {
    currentLoad.current?.abort();
    currentSave.current?.abort();
    currentLoad.current = null;
    currentSave.current = null;
    selection.current = null;
    restoring.current = null;
  }, []);

  useEffect(() => cancelRequests, [cancelRequests]);

  useEffect(() => {
    if (userId === currentUser.current) return;
    if (currentUser.current) {
      try {
        storeDraft(currentUser.current, null);
      } catch {
        // A disabled storage must not prevent switching accounts.
      }
    }
    currentUser.current = userId;
    cancelRequests();
    currentFile.current = null;
    setFile(null);
    showConfirmation(null);
    setLoading(false);
    setSaving(false);
    setError(null);
    setStorageWarning(false);
    setRecoveryFailed(false);
  }, [userId, cancelRequests, showConfirmation]);

  const loadFile = useCallback(
    async (input, draft) => {
      currentLoad.current?.abort();
      const controller = new AbortController();
      currentLoad.current = controller;
      setLoading(true);
      setError(null);

      try {
        const metadata = draft
          ? (await listTextFiles(controller.signal)).find(
              ({ _id }) => _id === draft.id,
            )
          : input;
        if (!isCodeFile(metadata)) throw new FileRequestError(404);
        const savedText = await readTextFile(metadata._id, controller.signal);
        if (
          currentLoad.current !== controller ||
          currentUser.current !== userId
        )
          return false;
        const text = draft?.text ?? savedText;
        const conflictBase =
          draft && savedText !== draft.savedText && text !== savedText
            ? draft.savedText
            : undefined;
        setDocument({
          id: metadata._id,
          name: metadata.name,
          userId,
          text,
          savedText,
          conflictBase,
          // A reload can interrupt the response to a save the user undid.
          reconfirmSave:
            draft?.savePending === true &&
            text === draft.savedText &&
            text === savedText,
          canWrite: canWriteFile(metadata, userId),
        });
        setFocusRequest((previous) => previous + 1);
        return true;
      } catch (reason) {
        if (currentLoad.current === controller)
          setError(errorMessage(reason, false));
        return false;
      } finally {
        if (currentLoad.current === controller) {
          currentLoad.current = null;
          setLoading(false);
        }
      }
    },
    [userId, setDocument],
  );

  const restore = useCallback(() => {
    if (!userId) return;
    if (!restoring.current) {
      let draft;
      try {
        draft = readDraft(userId);
      } catch {
        setStorageWarning(true);
      }
      if (!draft) {
        restoring.current = Promise.resolve(true);
      } else {
        setRecoveryFailed(false);
        const attempt = loadFile(null, draft).then((restored) => {
          if (!restored && restoring.current === attempt) {
            restoring.current = null;
            setRecoveryFailed(true);
          }
          return restored;
        });
        restoring.current = attempt;
      }
    }
    return restoring.current;
  }, [userId, loadFile]);

  useEffect(() => {
    if (isOpen) restore();
  }, [isOpen, restore]);

  function discardRecovery() {
    setDocument(null);
    restoring.current = Promise.resolve(true);
    setRecoveryFailed(false);
    setError(null);
  }

  const reconcileWriteAccess = useCallback(
    (files) => {
      const current = currentFile.current;
      if (!current || current.userId !== userId) return;
      const metadata = files.find(({ _id }) => _id === current.id);
      const canWrite = Boolean(metadata && canWriteFile(metadata, userId));
      if (canWrite !== current.canWrite) setDocument({ ...current, canWrite });
    },
    [userId, setDocument],
  );

  const leaveFile = useCallback(
    (proceed) => {
      if (pending.current) return;
      if (isDirty(currentFile.current) || currentSave.current) {
        setError(null);
        showConfirmation({ proceed });
      } else {
        proceed();
      }
    },
    [showConfirmation],
  );

  const activateEditor = useCallback(() => {
    const group = state.windowGroups.find(({ windows }) =>
      windows.includes(codeEditorApp.id),
    );
    if (
      group &&
      state.openApps.some(({ id }) => id === 'tab-manager-' + group.id)
    ) {
      dispatch({
        type: 'UPDATE_WINDOW_GROUP',
        payload: {
          groupId: group.id,
          updates: { activeWindow: codeEditorApp.id },
        },
      });
      dispatch({ type: 'SET_ACTIVE_APP', payload: 'tab-manager-' + group.id });
    } else {
      dispatch({ type: 'OPEN_APP', payload: codeEditorApp });
    }
  }, [dispatch, state.openApps, state.windowGroups]);

  const openFile = useCallback(
    async (input) => {
      if (!userId || !isCodeFile(input)) return;
      activateEditor();
      const request = {};
      selection.current = request;
      if (!(await restore()) || request !== selection.current) return;
      const current = currentFile.current;
      if (input._id === current?.id) {
        if (current.canWrite && !canWriteFile(input, userId)) {
          setDocument({ ...current, canWrite: false });
        }
        if (currentLoad.current) {
          currentLoad.current.abort();
          currentLoad.current = null;
          setLoading(false);
          setError(null);
        }
        setFocusRequest((previous) => previous + 1);
        return;
      }
      leaveFile(() => loadFile(input));
    },
    [userId, activateEditor, restore, leaveFile, loadFile, setDocument],
  );

  useEffect(
    () =>
      registerCloseHandler(codeEditorApp.id, (close) => {
        leaveFile(() => {
          cancelRequests();
          if (currentFile.current) setDocument(null);
          setError(null);
          setLoading(false);
          setRecoveryFailed(false);

          const group = state.windowGroups.find(({ windows }) =>
            windows.includes(codeEditorApp.id),
          );
          if (group) {
            dispatch({
              type: 'REMOVE_WINDOW_FROM_GROUP',
              payload: {
                windowId: codeEditorApp.id,
                groupId: group.id,
                tabGroupId: group.tabGroupId,
              },
            });
          }
          close();
        });
      }),
    [
      registerCloseHandler,
      leaveFile,
      cancelRequests,
      setDocument,
      dispatch,
      state.windowGroups,
    ],
  );

  const visibleFile = file?.userId === userId ? file : null;
  const dirty = isDirty(visibleFile);
  const shouldWarnBeforeUnload = dirty || saving;

  useEffect(() => {
    if (!shouldWarnBeforeUnload) return;
    const warn = (event) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [shouldWarnBeforeUnload]);

  function changeText(text) {
    const current = currentFile.current;
    if (
      current &&
      current.userId === userId &&
      current.canWrite &&
      !currentLoad.current
    ) {
      setDocument({
        ...current,
        text,
        conflictBase:
          text === current.savedText ? undefined : current.conflictBase,
      });
    }
  }

  async function write() {
    const snapshot = currentFile.current;
    if (!snapshot?.canWrite || currentLoad.current || currentSave.current)
      return false;
    if (!isDirty(snapshot)) return true;

    const controller = new AbortController();
    currentSave.current = controller;
    setDocument(snapshot);
    setSaving(true);
    setError(null);
    let committed = false;
    try {
      await writeTextFile(snapshot, controller.signal);
      committed =
        currentSave.current === controller && currentUser.current === userId;
      return committed;
    } catch (reason) {
      if (currentSave.current === controller)
        setError(errorMessage(reason, true));
      return false;
    } finally {
      if (currentSave.current === controller) {
        currentSave.current = null;
        const latest = currentFile.current;
        if (committed) {
          setDocument({
            ...latest,
            savedText: snapshot.text,
            conflictBase: undefined,
            reconfirmSave: false,
          });
        } else {
          setDocument({
            ...latest,
            reconfirmSave:
              latest.reconfirmSave ||
              (latest.text === latest.savedText &&
                latest.text !== snapshot.text),
          });
        }
        setSaving(false);
      }
    }
  }

  function save() {
    const current = currentFile.current;
    if (
      !current?.canWrite ||
      !isDirty(current) ||
      pending.current ||
      currentSave.current ||
      currentLoad.current
    )
      return;
    if (current.conflictBase !== undefined) {
      setError(null);
      showConfirmation({ proceed: null });
    } else {
      void write();
    }
  }

  async function confirmSave() {
    const active = pending.current;
    if (
      active &&
      (await write()) &&
      active === pending.current &&
      !isDirty(currentFile.current)
    ) {
      showConfirmation(null);
      active.proceed?.();
    }
  }

  function discard() {
    const active = pending.current;
    showConfirmation(null);
    active.proceed();
  }

  return (
    <CodeEditorContext.Provider
      value={{
        file: visibleFile,
        dirty,
        loading,
        saving,
        error: confirmation ? null : error,
        storageWarning,
        recoveryFailed,
        restore,
        discardRecovery,
        reconcileWriteAccess,
        focusRequest,
        openFile,
        changeText,
        save,
      }}
    >
      <OpenCodeFileContext.Provider value={openFile}>
        {children}
      </OpenCodeFileContext.Provider>
      {confirmation && visibleFile && !locked && (
        <CodeEditorDialog
          file={visibleFile}
          isLeaving={Boolean(confirmation.proceed)}
          saving={saving}
          error={error}
          onConfirm={confirmSave}
          onDiscard={discard}
          onCancel={() => showConfirmation(null)}
        />
      )}
    </CodeEditorContext.Provider>
  );
}

export function useCodeEditor() {
  return useContext(CodeEditorContext);
}

export function useOpenCodeFile() {
  return useContext(OpenCodeFileContext);
}

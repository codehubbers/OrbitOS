import { isFileId } from './files';

const draftKey = (userId) => 'orbitos-code-editor-draft:' + userId;

export const isDirty = (file) =>
  Boolean(file && (file.text !== file.savedText || file.reconfirmSave));

export function readDraft(userId) {
  const raw = sessionStorage.getItem(draftKey(userId));
  if (!raw) return null;
  let draft;
  try {
    draft = JSON.parse(raw);
  } catch {
    return null;
  }
  if (
    !isFileId(draft?.id) ||
    typeof draft.text !== 'string' ||
    typeof draft.savedText !== 'string'
  ) {
    return null;
  }
  return draft;
}

export function storeDraft(userId, file, savePending = false) {
  const key = draftKey(userId);
  if (!file || (!isDirty(file) && !savePending)) {
    sessionStorage.removeItem(key);
    return;
  }
  sessionStorage.setItem(
    key,
    JSON.stringify({
      id: file.id,
      text: file.text,
      savedText: file.conflictBase ?? file.savedText,
      savePending: savePending || file.reconfirmSave,
    }),
  );
}

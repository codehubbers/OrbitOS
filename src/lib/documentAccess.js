const PERMISSION_LEVEL = { view: 0, comment: 1, edit: 2 };

const sameId = (left, right) =>
  left !== null &&
  left !== undefined &&
  right !== null &&
  right !== undefined &&
  String(left) === String(right);

/** Return the document permission granted to a user, if any. */
export function getDocumentPermission(document, userId) {
  if (!document || userId === null || userId === undefined) return null;

  if (sameId(document.owner, userId)) return 'edit';

  const collaborator = document.collaborators?.find((entry) =>
    sameId(entry.user, userId),
  );
  if (collaborator && PERMISSION_LEVEL[collaborator.permission] !== undefined) {
    return collaborator.permission;
  }

  return document.permissions?.public ? 'view' : null;
}

export function hasDocumentPermission(document, userId, requiredPermission) {
  const granted = getDocumentPermission(document, userId);
  return (
    granted !== null &&
    PERMISSION_LEVEL[granted] >= PERMISSION_LEVEL[requiredPermission]
  );
}

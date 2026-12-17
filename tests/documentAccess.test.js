import {
  getDocumentPermission,
  hasDocumentPermission,
} from '@/lib/documentAccess';

const document = {
  owner: 'owner-id',
  collaborators: [
    { user: 'viewer-id', permission: 'view' },
    { user: 'editor-id', permission: 'edit' },
    { user: 'commenter-id', permission: 'comment' },
  ],
  permissions: { public: false },
};

describe('document permissions', () => {
  it('grants owners edit access', () => {
    expect(getDocumentPermission(document, 'owner-id')).toBe('edit');
    expect(hasDocumentPermission(document, 'owner-id', 'edit')).toBe(true);
  });

  it('respects collaborator permission levels', () => {
    expect(hasDocumentPermission(document, 'viewer-id', 'view')).toBe(true);
    expect(hasDocumentPermission(document, 'viewer-id', 'edit')).toBe(false);
    expect(hasDocumentPermission(document, 'commenter-id', 'comment')).toBe(
      true,
    );
    expect(hasDocumentPermission(document, 'commenter-id', 'edit')).toBe(
      false,
    );
    expect(hasDocumentPermission(document, 'editor-id', 'edit')).toBe(true);
  });

  it('grants public documents view access only', () => {
    const publicDocument = { ...document, permissions: { public: true } };

    expect(hasDocumentPermission(publicDocument, 'stranger', 'view')).toBe(
      true,
    );
    expect(hasDocumentPermission(publicDocument, 'stranger', 'edit')).toBe(
      false,
    );
  });

  it('denies access when the document or user is missing', () => {
    expect(getDocumentPermission(null, 'viewer-id')).toBeNull();
    expect(getDocumentPermission(document, null)).toBeNull();
    expect(hasDocumentPermission(document, 'stranger', 'view')).toBe(false);
  });
});

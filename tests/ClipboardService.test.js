/**
 * @fileoverview Unit tests for ClipboardService (#105)
 *
 * The service reads the current user and their permission through
 * getCurrentUser() and getCurrentUserPermissions(), which are not defined on
 * the class yet, so each test stubs them on the singleton.
 */

import clipboardService from '../src/system/services/ClipboardService';

const setSystemClipboard = (clipboard, isSecureContext = true) => {
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: clipboard,
  });
  Object.defineProperty(window, 'isSecureContext', {
    configurable: true,
    value: isSecureContext,
  });
};

const stubUser = (permission = 'edit', user = 'alice') => {
  clipboardService.getCurrentUser = jest.fn(() => user);
  clipboardService.getCurrentUserPermissions = jest.fn(() => permission);
};

let systemClipboard;
let warnSpy;

beforeEach(() => {
  systemClipboard = {
    writeText: jest.fn().mockResolvedValue(undefined),
    readText: jest.fn().mockResolvedValue('from system'),
  };
  setSystemClipboard(systemClipboard);
  stubUser();
  warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  clipboardService.clipboardData.clear();
  delete clipboardService.socket;
  delete clipboardService.getCurrentUser;
  delete clipboardService.getCurrentUserPermissions;
  warnSpy.mockRestore();
});

describe('copyToSharedClipboard', () => {
  it('stores the data with owner, permission and timestamp', async () => {
    await clipboardService.copyToSharedClipboard('hello', 'doc-1', 'comment');

    const item = clipboardService.clipboardData.get('doc-1');
    expect(item.data).toBe('hello');
    expect(item.owner).toBe('alice');
    expect(item.permission).toBe('comment');
    expect(item.timestamp).toBeInstanceOf(Date);
  });

  it('uses view as the default permission', async () => {
    await clipboardService.copyToSharedClipboard('hello', 'doc-1');

    expect(clipboardService.clipboardData.get('doc-1').permission).toBe('view');
  });

  it('replaces the previous entry for the same document', async () => {
    await clipboardService.copyToSharedClipboard('first', 'doc-1');
    await clipboardService.copyToSharedClipboard('second', 'doc-1');

    expect(clipboardService.clipboardData.size).toBe(1);
    expect(clipboardService.clipboardData.get('doc-1').data).toBe('second');
  });

  it('writes strings to the system clipboard as they are', async () => {
    await clipboardService.copyToSharedClipboard('hello', 'doc-1');

    expect(systemClipboard.writeText).toHaveBeenCalledWith('hello');
  });

  it('writes objects to the system clipboard as JSON', async () => {
    const data = { text: 'hello', bold: true };

    await clipboardService.copyToSharedClipboard(data, 'doc-1');

    expect(systemClipboard.writeText).toHaveBeenCalledWith(
      JSON.stringify(data),
    );
  });

  it('skips the system clipboard outside a secure context', async () => {
    setSystemClipboard(systemClipboard, false);

    await clipboardService.copyToSharedClipboard('hello', 'doc-1');

    expect(systemClipboard.writeText).not.toHaveBeenCalled();
    expect(clipboardService.clipboardData.has('doc-1')).toBe(true);
  });

  it('skips the system clipboard when the browser has none', async () => {
    setSystemClipboard(undefined);

    await clipboardService.copyToSharedClipboard('hello', 'doc-1');

    expect(clipboardService.clipboardData.has('doc-1')).toBe(true);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('sends the update to collaborators when a socket is set', async () => {
    clipboardService.socket = { emit: jest.fn() };

    await clipboardService.copyToSharedClipboard('hello', 'doc-1', 'edit');

    expect(clipboardService.socket.emit).toHaveBeenCalledWith(
      'clipboard-update',
      { documentId: 'doc-1', data: 'hello', permission: 'edit' },
    );
  });

  it('keeps the shared copy and warns when the system clipboard fails', async () => {
    systemClipboard.writeText.mockRejectedValue(new Error('denied'));

    await expect(
      clipboardService.copyToSharedClipboard('hello', 'doc-1'),
    ).resolves.toBeUndefined();

    expect(clipboardService.clipboardData.get('doc-1').data).toBe('hello');
    expect(warnSpy).toHaveBeenCalledWith(
      'Failed to access system clipboard:',
      expect.any(Error),
    );
  });
});

describe('pasteFromSharedClipboard', () => {
  it('returns the shared data when the user has enough permission', async () => {
    stubUser('edit');
    await clipboardService.copyToSharedClipboard('hello', 'doc-1', 'comment');

    await expect(
      clipboardService.pasteFromSharedClipboard('doc-1'),
    ).resolves.toBe('hello');
  });

  it('returns null when the user does not have enough permission', async () => {
    await clipboardService.copyToSharedClipboard('secret', 'doc-1', 'edit');
    stubUser('view');

    await expect(
      clipboardService.pasteFromSharedClipboard('doc-1'),
    ).resolves.toBeNull();
  });

  it('falls back to the system clipboard when nothing is shared', async () => {
    await expect(
      clipboardService.pasteFromSharedClipboard('unknown-doc'),
    ).resolves.toBe('from system');
    expect(systemClipboard.readText).toHaveBeenCalled();
  });

  it('returns null when nothing is shared and there is no system clipboard', async () => {
    setSystemClipboard(undefined);

    await expect(
      clipboardService.pasteFromSharedClipboard('unknown-doc'),
    ).resolves.toBeNull();
  });

  it('returns null and warns when reading the system clipboard fails', async () => {
    systemClipboard.readText.mockRejectedValue(new Error('denied'));

    await expect(
      clipboardService.pasteFromSharedClipboard('unknown-doc'),
    ).resolves.toBeNull();
    expect(warnSpy).toHaveBeenCalledWith(
      'Failed to read from clipboard:',
      expect.any(Error),
    );
  });
});

describe('hasPermission', () => {
  it.each([
    ['view', 'view', true],
    ['view', 'comment', false],
    ['view', 'edit', false],
    ['comment', 'view', true],
    ['comment', 'comment', true],
    ['comment', 'edit', false],
    ['edit', 'view', true],
    ['edit', 'comment', true],
    ['edit', 'edit', true],
  ])(
    'a %s user asking for %s gets %s',
    (userPermission, required, expected) => {
      stubUser(userPermission);

      expect(clipboardService.hasPermission(required)).toBe(expected);
    },
  );

  it('denies an unknown user permission', () => {
    stubUser('owner');

    expect(clipboardService.hasPermission('view')).toBe(false);
  });
});

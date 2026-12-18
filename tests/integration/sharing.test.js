import registerHandler from '@/pages/api/auth/register';
import meHandler from '@/pages/api/auth/me';
import filesHandler from '@/pages/api/files/index';
import fileHandler from '@/pages/api/files/[id]';
import shareFileHandler from '@/pages/api/files/share';
import shareDocumentHandler from '@/pages/api/documents/share';
import Document from '@/models/Document';
import { createClient, startApiServer } from './helpers/apiServer';

let api;
let owner;
let friend;
let stranger;

async function register(username) {
  const browser = createClient(api.url);
  const res = await browser.post('/api/auth/register', {
    username,
    email: `${username}@example.com`,
    password: `${username}-password`,
  });
  expect(res.status).toBe(201);
  return browser;
}

async function createFile(user, name, content) {
  const res = await user.post('/api/files', { name, content });
  expect(res.status).toBe(201);
  return res.body.file._id;
}

const share = (from, documentId, userEmail, permission) =>
  from.post('/api/files/share', { documentId, userEmail, permission });

const names = (res) => res.body.files.map((file) => file.name);

beforeAll(async () => {
  api = await startApiServer({
    '/api/auth/register': registerHandler,
    '/api/auth/me': meHandler,
    '/api/files': filesHandler,
    '/api/files/share': shareFileHandler,
    '/api/files/[id]': fileHandler,
    '/api/documents/share': shareDocumentHandler,
  });
  owner = await register('owner');
  friend = await register('friend');
  stranger = await register('stranger');
});

afterAll(() => api.close());

describe('sharing a file', () => {
  it('lets a viewer list and read it, but not save over it', async () => {
    const id = await createFile(owner, 'plan.txt', 'v1');
    expect((await share(owner, id, 'friend@example.com', 'view')).status).toBe(
      200,
    );

    expect(names(await friend.get('/api/files'))).toContain('plan.txt');
    expect((await friend.get(`/api/files/${id}`)).text).toBe('v1');

    const save = await friend.post('/api/files', { id, content: 'v2' });
    expect(save.status).toBe(404);
    expect((await owner.get(`/api/files/${id}`)).text).toBe('v1');
  });

  it('lets an editor save, once the owner upgrades the permission', async () => {
    const id = await createFile(owner, 'notes.txt', 'v1');
    await share(owner, id, 'friend@example.com', 'view');
    expect((await share(owner, id, 'friend@example.com', 'edit')).status).toBe(
      200,
    );

    const save = await friend.post('/api/files', { id, content: 'v2' });
    expect(save.status).toBe(200);
    expect((await owner.get(`/api/files/${id}`)).text).toBe('v2');
  });

  it('gives nothing to users it was not shared with', async () => {
    const id = await createFile(owner, 'team.txt', 'members only');
    await share(owner, id, 'friend@example.com', 'edit');

    expect(names(await stranger.get('/api/files'))).not.toContain('team.txt');
    expect((await stranger.get(`/api/files/${id}`)).status).toBe(404);
    const save = await stranger.post('/api/files', { id, content: 'mine' });
    expect(save.status).toBe(404);
  });

  it('can only be done by the owner, not by a collaborator', async () => {
    const id = await createFile(owner, 'budget.txt', '42');
    await share(owner, id, 'friend@example.com', 'edit');

    const reshare = await share(friend, id, 'stranger@example.com', 'edit');
    expect(reshare.status).toBe(404);
    expect((await stranger.get(`/api/files/${id}`)).status).toBe(404);
  });

  it('answers 404 for an email with no account', async () => {
    const id = await createFile(owner, 'invite.txt', 'hi');
    const res = await share(owner, id, 'nobody@example.com', 'view');
    expect(res.status).toBe(404);
  });

  it('lets a collaborator leave the file without deleting it', async () => {
    const id = await createFile(owner, 'shared.txt', 'keep me');
    await share(owner, id, 'friend@example.com', 'edit');

    const left = await friend.delete(`/api/files/${id}`);
    expect(left.status).toBe(200);
    expect(left.body.message).toBe('File unshared successfully');

    expect((await friend.get(`/api/files/${id}`)).status).toBe(404);
    expect((await owner.get(`/api/files/${id}`)).text).toBe('keep me');
  });
});

describe('sharing a document', () => {
  let documentId;

  beforeAll(async () => {
    // Documents are created over the collaboration socket, which has no
    // HTTP route, so this one is written straight to the database.
    const me = await owner.get('/api/auth/me');
    const document = await Document.create({
      title: 'Roadmap',
      owner: me.body.user.id,
    });
    documentId = document._id.toString();
  });

  it('adds the collaborator with the chosen permission', async () => {
    const res = await owner.post('/api/documents/share', {
      documentId,
      userEmail: 'friend@example.com',
      permission: 'comment',
    });
    expect(res.status).toBe(200);
    expect(res.body.document.collaborators).toHaveLength(1);
    expect(res.body.document.collaborators[0].permission).toBe('comment');
  });

  it('can only be done by the owner', async () => {
    const res = await friend.post('/api/documents/share', {
      documentId,
      userEmail: 'stranger@example.com',
      permission: 'edit',
    });
    expect(res.status).toBe(404);
    const stored = await Document.findById(documentId).lean();
    expect(stored.collaborators).toHaveLength(1);
  });
});

describe('sharing without a session', () => {
  it('answers 401', async () => {
    const id = await createFile(owner, 'locked.txt', '');
    const anonymous = createClient(api.url);
    expect(
      (await share(anonymous, id, 'friend@example.com', 'view')).status,
    ).toBe(401);
    const document = await anonymous.post('/api/documents/share', {
      documentId: id,
      userEmail: 'friend@example.com',
      permission: 'view',
    });
    expect(document.status).toBe(401);
  });
});

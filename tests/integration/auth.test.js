import registerHandler from '@/pages/api/auth/register';
import loginHandler from '@/pages/api/auth/login';
import meHandler from '@/pages/api/auth/me';
import logoutHandler from '@/pages/api/auth/logout';
import changePasswordHandler from '@/pages/api/auth/change-password';
import User from '@/models/User';
import { createClient, startApiServer } from './helpers/apiServer';

let api;

beforeAll(async () => {
  api = await startApiServer({
    '/api/auth/register': registerHandler,
    '/api/auth/login': loginHandler,
    '/api/auth/me': meHandler,
    '/api/auth/logout': logoutHandler,
    '/api/auth/change-password': changePasswordHandler,
  });
});

afterAll(() => api.close());

describe('register → me → logout', () => {
  it('signs a new user in with a session cookie and signs them out', async () => {
    const browser = createClient(api.url);

    const registered = await browser.post('/api/auth/register', {
      username: 'ada',
      email: 'ada@example.com',
      password: 'correct horse',
    });
    expect(registered.status).toBe(201);
    expect(browser.hasSession()).toBe(true);

    const me = await browser.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toMatchObject({
      username: 'ada',
      email: 'ada@example.com',
      displayName: 'ada',
    });
    expect(me.body.user).not.toHaveProperty('passwordHash');

    const loggedOut = await browser.post('/api/auth/logout');
    expect(loggedOut.status).toBe(200);
    expect(browser.hasSession()).toBe(false);

    expect((await browser.get('/api/auth/me')).status).toBe(401);
  });
});

async function register(user) {
  const browser = createClient(api.url);
  const res = await browser.post('/api/auth/register', user);
  expect(res.status).toBe(201);
  return browser;
}

describe('login', () => {
  const grace = {
    username: 'grace',
    email: 'grace@example.com',
    password: 'cobol-1959',
  };

  beforeAll(() => register(grace));

  it('opens a session with the right password, whatever the email case', async () => {
    const browser = createClient(api.url);
    const res = await browser.post('/api/auth/login', {
      email: 'Grace@Example.com',
      password: grace.password,
    });
    expect(res.status).toBe(200);
    expect(res.body.user.username).toBe('grace');
    expect((await browser.get('/api/auth/me')).status).toBe(200);
  });

  it('refuses a wrong password without opening a session', async () => {
    const browser = createClient(api.url);
    const res = await browser.post('/api/auth/login', {
      email: grace.email,
      password: 'not-it',
    });
    expect(res.status).toBe(401);
    expect(browser.hasSession()).toBe(false);
  });

  it('stores a bcrypt hash, never the password itself', async () => {
    const stored = await User.findOne({ email: grace.email }).lean();
    expect(stored.passwordHash).not.toBe(grace.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });
});

describe('register', () => {
  it('refuses an email that is already registered, in any case', async () => {
    await register({
      username: 'linus',
      email: 'linus@example.com',
      password: 'tux-1991',
    });
    const again = await createClient(api.url).post('/api/auth/register', {
      username: 'linus2',
      email: 'LINUS@example.com',
      password: 'tux-1991',
    });
    expect(again.status).toBe(400);
    expect(again.body.error).toBe('Email already registered');
  });
});

describe('change password', () => {
  it('ends the other sessions but keeps the one that made the change', async () => {
    const account = {
      username: 'margaret',
      email: 'margaret@example.com',
      password: 'apollo-11',
    };
    const laptop = await register(account);
    const phone = createClient(api.url);
    expect((await phone.post('/api/auth/login', account)).status).toBe(200);
    expect((await phone.get('/api/auth/me')).status).toBe(200);

    // Token timestamps have one-second precision, and a token issued in the
    // same second as the change stays valid by design.
    await new Promise((resolve) => setTimeout(resolve, 1100));

    const changed = await laptop.post('/api/auth/change-password', {
      currentPassword: account.password,
      newPassword: 'apollo-13',
    });
    expect(changed.status).toBe(200);

    expect((await laptop.get('/api/auth/me')).status).toBe(200);
    expect((await phone.get('/api/auth/me')).status).toBe(401);

    const oldPassword = await createClient(api.url).post('/api/auth/login', {
      email: account.email,
      password: account.password,
    });
    expect(oldPassword.status).toBe(401);
  });
});

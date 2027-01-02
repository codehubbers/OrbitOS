// The mailer behind forgot-password: a working reset code must never
// reach the production logs, and without SMTP only development may
// log it (local sign-in has no mailbox to read).
import { sendPasswordResetEmail } from '@/lib/mailer';

const mockSendMail = jest.fn(async () => ({}));

jest.mock('nodemailer', () => ({
  createTransport: jest.fn(() => ({ sendMail: mockSendMail })),
}));

const CODE = 'c'.repeat(64);
const EMAIL = 'ada@example.com';

const loggedText = () =>
  [...console.info.mock.calls, ...console.error.mock.calls]
    .flat()
    .map(String)
    .join(' ');

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, 'info').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
  delete process.env.SMTP_HOST;
  process.env.NODE_ENV = 'test';
});

afterEach(() => {
  delete process.env.SMTP_HOST;
  process.env.NODE_ENV = 'test';
});

it('logs the code in development when SMTP is not configured', async () => {
  process.env.NODE_ENV = 'development';

  const sent = await sendPasswordResetEmail(EMAIL, CODE, null);

  expect(sent).toBe(false);
  expect(mockSendMail).not.toHaveBeenCalled();
  expect(loggedText()).toContain(CODE);
});

it('never logs the code outside development when SMTP is not configured', async () => {
  process.env.NODE_ENV = 'production';

  const sent = await sendPasswordResetEmail(EMAIL, CODE, null);

  expect(sent).toBe(false);
  expect(mockSendMail).not.toHaveBeenCalled();
  expect(loggedText()).not.toContain(CODE);
});

it('emails the code, with the link only when one was built', async () => {
  process.env.SMTP_HOST = 'smtp.example.com';
  const url = `https://orbitos.example/auth?resetToken=${CODE}`;

  const sent = await sendPasswordResetEmail(EMAIL, CODE, url);

  expect(sent).toBe(true);
  expect(mockSendMail).toHaveBeenCalledTimes(1);
  const mail = mockSendMail.mock.calls[0][0];
  expect(mail.to).toBe(EMAIL);
  expect(mail.text).toContain(CODE);
  expect(mail.text).toContain(url);

  mockSendMail.mockClear();
  await sendPasswordResetEmail(EMAIL, CODE, null);
  expect(mockSendMail.mock.calls[0][0].text).not.toContain('evil.example');
  expect(mockSendMail.mock.calls[0][0].text).not.toContain('open this link');
});

// #219: the auth cards painted white text regardless of the theme, which made
// them unreadable on Solarized Light. The tokens can only help if the forms
// actually read them, so this checks the rendered markup, not the table.
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginForm from '@/components/auth/LoginForm';
import RegisterForm from '@/components/auth/RegisterForm';

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn(),
    loginLocalAdmin: jest.fn(),
    register: jest.fn(),
  }),
}));

// The forms translate with useI18n; the real provider isn't needed here.
jest.mock('@/context/I18nContext', () =>
  require('./helpers/mockI18n').createI18nMock(),
);

/**
 * Read a presentation token the way the browser would: the card root
 * publishes custom properties that descendants resolve through their classes,
 * and jsdom never evaluates those, so walk up to where they are declared.
 */
function tokenOf(element, name) {
  let node = element;
  while (node && !node.style.getPropertyValue(name)) {
    node = node.parentElement;
  }
  return node ? node.style.getPropertyValue(name).trim() : undefined;
}

const expectNoHardCodedWhite = () =>
  document
    .querySelectorAll('[class]')
    .forEach((node) =>
      expect(node.getAttribute('class')).not.toMatch(
        /\b(?:text|bg|border|placeholder)-white\b/,
      ),
    );

const renderLogin = (id) =>
  render(<LoginForm onSuccess={jest.fn()} onBack={jest.fn()} theme={{ id }} />);

const renderRegister = (id) =>
  render(
    <RegisterForm onSuccess={jest.fn()} onBack={jest.fn()} theme={{ id }} />,
  );

describe('auth forms follow the active theme', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('paints the sign-in card with the Solarized tokens', () => {
    renderLogin('solarized');

    const heading = screen.getByRole('heading', { name: 'Welcome Back' });
    expect(tokenOf(heading, '--auth-heading')).toBe('#073642');
    expect(tokenOf(heading, '--auth-muted')).toBe('rgba(7, 54, 66, 0.82)');
    expect(screen.getByPlaceholderText('Enter your email')).toHaveStyle({
      color: 'rgb(7, 54, 66)',
    });
    expectNoHardCodedWhite();
  });

  it('paints the registration card with the Solarized tokens', () => {
    renderRegister('solarized');

    const heading = screen.getByRole('heading', { name: 'Join OrbitOS' });
    expect(tokenOf(heading, '--auth-heading')).toBe('#073642');
    expect(screen.getByPlaceholderText('Choose a username')).toHaveStyle({
      color: 'rgb(7, 54, 66)',
    });
    expect(
      screen.getByPlaceholderText('Choose a username').className,
    ).toContain('border-[color:var(--auth-field-border)]');
    expectNoHardCodedWhite();
  });

  it('does not force dark text on a theme with a dark gradient', () => {
    renderLogin('nord');

    const heading = screen.getByRole('heading', { name: 'Welcome Back' });
    expect(tokenOf(heading, '--auth-heading')).toBe('#eceff4');
    expectNoHardCodedWhite();
  });

  it('gives every themed input its own focus ring colour', () => {
    // Tailwind's base layer declares --tw-ring-color on every element, so a
    // ring colour published on the card root is never inherited by the inputs.
    // The ring has to be set where the ring is drawn.
    renderLogin('nord');
    renderRegister('nord');

    const inputs = Array.from(document.querySelectorAll('input')).filter(
      (input) => input.type !== 'checkbox',
    );
    expect(inputs.length).toBeGreaterThan(0);
    inputs.forEach((input) =>
      expect(input.className).toContain(
        'focus:ring-[color:var(--auth-field-border)]',
      ),
    );

    Array.from(document.querySelectorAll('[style]')).forEach((node) =>
      expect(node.style.getPropertyValue('--tw-ring-color')).toBe(''),
    );
  });

  it('drops the available border once the username is too short', async () => {
    // Reviewer's repro: type "abc" (available), shorten it to "ab", submit.
    // The success border used to be appended next to the error border and
    // ranked above it in the compiled stylesheet, so the field stayed green
    // under a red "at least 3 characters" message.
    global.fetch = jest.fn(() =>
      Promise.resolve({ json: () => Promise.resolve({ available: true }) }),
    );
    renderRegister('nord');

    const username = screen.getByPlaceholderText('Choose a username');
    fireEvent.change(username, { target: { value: 'abc' } });
    await waitFor(() =>
      expect(username.className).toContain(
        'border-[color:var(--auth-success)]',
      ),
    );

    fireEvent.change(username, { target: { value: 'ab' } });
    fireEvent.click(document.querySelector('button[type="submit"]'));
    await waitFor(() =>
      expect(username.className).toContain('border-[color:var(--auth-error)]'),
    );
    expect(username.className).not.toContain(
      'border-[color:var(--auth-success)]',
    );

    delete global.fetch;
  });

  it('gives both cards the same back button', () => {
    renderLogin('nord');
    renderRegister('nord');

    const backs = Array.from(document.querySelectorAll('button')).filter(
      (button) => button.textContent.trim() === '←',
    );

    expect(backs).toHaveLength(2);
    expect(backs[0].className).toBe(backs[1].className);
    expect(backs[0].className).toContain('bg-[color:var(--auth-card-surface)]');

    // Registration used to leave the token the button reads undefined.
    Array.from(document.querySelectorAll('h2')).forEach((heading) =>
      expect(tokenOf(heading, '--auth-card-surface')).toBe(
        'rgba(59, 66, 82, 0.6)',
      ),
    );
  });

  it('falls back to the Light tokens when no theme id is given', () => {
    renderRegister('');

    const heading = screen.getByRole('heading', { name: 'Join OrbitOS' });
    expect(tokenOf(heading, '--auth-heading')).toBe('#ffffff');
  });
});

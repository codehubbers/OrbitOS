// #219: the auth cards painted white text regardless of the theme, which made
// them unreadable on Solarized Light. The tokens can only help if the forms
// actually read them, so this checks the rendered markup, not the table.
import { render, screen } from '@testing-library/react';
import LoginForm from '@/components/auth/LoginForm';
import RegisterForm from '@/components/auth/RegisterForm';

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn(),
    loginLocalAdmin: jest.fn(),
    register: jest.fn(),
  }),
}));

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

  it('falls back to the Light tokens when no theme id is given', () => {
    renderRegister('');

    const heading = screen.getByRole('heading', { name: 'Join OrbitOS' });
    expect(tokenOf(heading, '--auth-heading')).toBe('#ffffff');
  });
});

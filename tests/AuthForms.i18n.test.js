// #100: the login and register forms read every visible string from the
// locale files, so switching language must change them without a reload.
import { fireEvent, render, screen } from '@testing-library/react';
import LoginForm from '@/components/auth/LoginForm';
import { messagesFor } from '@/lib/i18n';
import RegisterForm from '@/components/auth/RegisterForm';

let mockLocale = 'en';

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    login: jest.fn(),
    loginLocalAdmin: jest.fn(),
    register: jest.fn(),
  }),
}));

jest.mock('@/context/I18nContext', () =>
  require('./helpers/mockI18n').createI18nMock(() => mockLocale),
);

const THEME = { id: 'dark' };

const renderLogin = () =>
  render(<LoginForm onSuccess={jest.fn()} onBack={jest.fn()} theme={THEME} />);

const renderRegister = () =>
  render(
    <RegisterForm onSuccess={jest.fn()} onBack={jest.fn()} theme={THEME} />,
  );

const submitForm = () => fireEvent.submit(document.querySelector('form'));

const typeInto = (placeholder, value) =>
  fireEvent.change(screen.getByPlaceholderText(placeholder), {
    target: { value },
  });

beforeEach(() => {
  mockLocale = 'en';
  global.fetch = jest.fn().mockResolvedValue({
    json: async () => ({ available: true }),
  });
});

afterEach(() => {
  document.body.innerHTML = '';
});

describe('LoginForm translation', () => {
  it('shows the Spanish texts when the language is es', () => {
    mockLocale = 'es';
    renderLogin();

    expect(
      screen.getByRole('heading', { name: 'Hola de nuevo' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Correo electrónico')).toBeInTheDocument();
    expect(screen.getByLabelText('Contraseña')).toBeInTheDocument();
    expect(screen.getByText('Recuérdame')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Iniciar sesión' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Mostrar contraseña' }),
    ).toBeInTheDocument();
  });

  it('translates the validation errors', () => {
    mockLocale = 'es';
    renderLogin();

    submitForm();

    expect(
      screen.getByText('El correo electrónico es obligatorio'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('La contraseña es obligatoria'),
    ).toBeInTheDocument();
  });

  it('keeps English as the default', () => {
    renderLogin();

    expect(
      screen.getByRole('heading', { name: 'Welcome Back' }),
    ).toBeInTheDocument();
  });
});

describe('RegisterForm translation', () => {
  it('shows the Spanish texts when the language is es', () => {
    mockLocale = 'es';
    renderRegister();

    expect(
      screen.getByRole('heading', { name: 'Únete a OrbitOS' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Nombre de usuario')).toBeInTheDocument();
    expect(screen.getByLabelText('Confirmar contraseña')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Crear cuenta' }),
    ).toBeInTheDocument();
  });

  it('fills the minimum lengths into the translated errors', () => {
    mockLocale = 'es';
    renderRegister();

    typeInto('Elige un nombre de usuario', 'ab');
    submitForm();

    expect(
      screen.getByText('El nombre de usuario debe tener al menos 3 caracteres'),
    ).toBeInTheDocument();
  });

  it.each(['en', 'es', 'de', 'ja', 'tr', 'zh-CN', 'zh-HK'])(
    'renders both legal links inside the sentence in %s',
    (locale) => {
      mockLocale = locale;
      renderRegister();

      // getByLabelText can't reach the label text itself because the links
      // are buttons nested inside it.
      const label = document.querySelector('label[for$="-accept-terms"]');
      const [termsLink, privacyLink] = label.querySelectorAll('button');
      const { termsAgreement, termsOfService, privacyPolicy } =
        messagesFor(locale).auth.register;

      expect(label.querySelectorAll('button')).toHaveLength(2);
      expect(termsLink).toHaveTextContent(termsOfService);
      expect(privacyLink).toHaveTextContent(privacyPolicy);
      expect(label.textContent).toBe(
        termsAgreement
          .replace('{{terms}}', termsOfService)
          .replace('{{privacy}}', privacyPolicy),
      );
    },
  );
});

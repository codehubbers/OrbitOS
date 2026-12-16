import { fireEvent, render, screen } from '@testing-library/react';
import BrowserApp from '@/pages/apps/browser';
import { isFrameBlocked, normalizeUrl } from '@/lib/browserUrl';

let mockLocale = 'en';

jest.mock('@/context/I18nContext', () => ({
  useI18n: () => {
    const { messagesFor, translate } = jest.requireActual('@/lib/i18n');
    return {
      locale: mockLocale,
      t: (key, vars) =>
        translate(messagesFor(mockLocale), messagesFor('en'), key, vars),
    };
  },
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: { bg: '', text: '', input: '', button: '', text_subtle: '' },
      window: { header: '' },
    },
  }),
}));

beforeEach(() => {
  mockLocale = 'en';
});

describe('normalizeUrl', () => {
  it('adds https to bare hosts', () => {
    expect(normalizeUrl('example.com')).toBe('https://example.com/');
    expect(normalizeUrl('  en.wikipedia.org/wiki/Mars ')).toBe(
      'https://en.wikipedia.org/wiki/Mars',
    );
    expect(normalizeUrl('localhost:3000')).toBe('https://localhost:3000/');
  });

  it('keeps http and https URLs', () => {
    expect(normalizeUrl('http://example.com/a?b=1')).toBe(
      'http://example.com/a?b=1',
    );
  });

  it('turns plain words into a Wikipedia search', () => {
    expect(normalizeUrl('open source')).toBe(
      'https://en.wikipedia.org/w/index.php?search=open%20source',
    );
  });

  it('rejects dangerous schemes', () => {
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeUrl('JaVaScRiPt:alert(1)')).toBeNull();
    expect(normalizeUrl('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(normalizeUrl('file:///etc/passwd')).toBeNull();
    expect(normalizeUrl('')).toBeNull();
  });
});

describe('isFrameBlocked', () => {
  it('matches known hosts and their subdomains', () => {
    expect(isFrameBlocked('https://www.google.com/')).toBe(true);
    expect(isFrameBlocked('https://github.com/codehubbers')).toBe(true);
    expect(isFrameBlocked('https://example.com/')).toBe(false);
    expect(isFrameBlocked('https://notgoogle.com/')).toBe(false);
  });
});

describe('BrowserApp', () => {
  const type = (value) => {
    fireEvent.change(screen.getByLabelText('Address'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
  };

  it('starts on the start page without loading a frame', () => {
    const { container } = render(<BrowserApp />);
    expect(screen.getByText('Start page')).toBeInTheDocument();
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('loads frame-friendly sites in a sandboxed iframe', () => {
    const { container } = render(<BrowserApp />);
    type('example.com');
    const frame = container.querySelector('iframe');
    expect(frame).toHaveAttribute('src', 'https://example.com/');
    expect(frame).toHaveAttribute('sandbox');
    expect(
      screen.getByRole('link', { name: 'Open in new tab' }),
    ).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('shows an open-in-new-tab card for sites that block framing', () => {
    const { container } = render(<BrowserApp />);
    type('google.com');
    expect(container.querySelector('iframe')).toBeNull();
    expect(
      screen.getByText("google.com can't be shown here"),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'Open google.com in a new tab' }),
    ).toHaveAttribute('href', 'https://google.com/');
  });

  it('refuses javascript: URLs', () => {
    const { container } = render(<BrowserApp />);
    type('javascript:alert(document.cookie)');
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Only http:// and https://',
    );
    expect(container.querySelector('iframe')).toBeNull();
  });

  it('renders localized controls and blocked messages when locale changes', () => {
    mockLocale = 'de';
    render(<BrowserApp />);
    expect(
      screen.getByRole('heading', { name: 'Startseite' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Adresse')).toHaveAttribute(
      'placeholder',
      'URL eingeben oder Wikipedia durchsuchen',
    );

    fireEvent.change(screen.getByLabelText('Adresse'), {
      target: { value: 'google.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Öffnen' }));
    expect(
      screen.getByText('google.com kann hier nicht angezeigt werden'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: 'google.com in neuem Tab öffnen' }),
    ).toHaveAttribute('href', 'https://google.com/');
  });
});

describe('BrowserApp history', () => {
  const type = (value) => {
    fireEvent.change(screen.getByLabelText('Address'), { target: { value } });
    fireEvent.click(screen.getByRole('button', { name: 'Go' }));
  };
  const frameSrc = (c) => c.querySelector('iframe')?.getAttribute('src');

  it('goes back and forward between opened pages and the start page', () => {
    const { container } = render(<BrowserApp />);
    expect(screen.getByRole('button', { name: 'Back' })).toBeDisabled();

    type('example.com');
    type('en.wikipedia.org/wiki/Mars');
    expect(frameSrc(container)).toBe('https://en.wikipedia.org/wiki/Mars');

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(frameSrc(container)).toBe('https://example.com/');
    expect(screen.getByLabelText('Address')).toHaveValue(
      'https://example.com/',
    );

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByText('Start page')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Forward' }));
    expect(frameSrc(container)).toBe('https://example.com/');
  });

  it('drops forward history after opening a new page', () => {
    const { container } = render(<BrowserApp />);
    type('example.com');
    type('archive.org');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    type('en.wikipedia.org');
    expect(frameSrc(container)).toBe('https://en.wikipedia.org/');
    expect(screen.getByRole('button', { name: 'Forward' })).toBeDisabled();
  });

  it('reload re-mounts the frame', () => {
    const { container } = render(<BrowserApp />);
    expect(screen.getByRole('button', { name: 'Reload' })).toBeDisabled();
    type('example.com');
    const before = container.querySelector('iframe');
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));
    const after = container.querySelector('iframe');
    expect(after).not.toBe(before);
    expect(after).toHaveAttribute('src', 'https://example.com/');
  });
});

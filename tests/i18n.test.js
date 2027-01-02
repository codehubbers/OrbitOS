// tests/i18n.test.js
//
// Guards the i18n layer (#100): locale files must stay in key-parity with
// en.json so no language renders raw keys, and the resolution/fallback
// helpers must behave for the browser languages we actually see.

import {
  DEFAULT_LOCALE,
  LOCALES,
  dirFor,
  localeFromNavigator,
  messagesFor,
  resolveLocale,
  translate,
} from '@/lib/i18n';
import en from '@/locales/en.json';

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

describe('locale files', () => {
  it('every shipped locale has exactly the same keys as en.json', () => {
    const enKeys = flatten(en).sort();
    for (const locale of LOCALES) {
      expect(flatten(locale.messages).sort()).toEqual(enKeys);
    }
  });

  it('has no empty translations anywhere', () => {
    for (const locale of LOCALES) {
      for (const key of flatten(locale.messages)) {
        const value = key
          .split('.')
          .reduce((acc, part) => acc[part], locale.messages);
        expect(typeof value).toBe('string');
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('ships the first-rollout languages plus English, Japanese, Turkish and French', () => {
    expect(LOCALES.map((l) => l.id).sort()).toEqual([
      'de',
      'en',
      'es',
      'fr',
      'ja',
      'tr',
      'zh-CN',
      'zh-HK',
    ]);
  });

  it('gives every locale a display name and a valid text direction', () => {
    for (const locale of LOCALES) {
      expect(locale.name.trim().length).toBeGreaterThan(0);
      expect(['ltr', 'rtl']).toContain(locale.dir);
    }
  });
});

describe('resolveLocale', () => {
  it('matches shipped ids case-insensitively', () => {
    expect(resolveLocale('zh-cn')).toBe('zh-CN');
    expect(resolveLocale('DE')).toBe('de');
  });

  it('maps regional variants to their base language', () => {
    expect(resolveLocale('de-DE')).toBe('de');
    expect(resolveLocale('es-MX')).toBe('es');
  });

  it('returns null for unknown languages', () => {
    expect(resolveLocale('it-IT')).toBeNull();
    expect(resolveLocale('')).toBeNull();
    expect(resolveLocale(undefined)).toBeNull();
  });
});

describe('localeFromNavigator', () => {
  it('uses exact matches when we ship the language', () => {
    expect(localeFromNavigator('zh-CN')).toBe('zh-CN');
    expect(localeFromNavigator('es-ES')).toBe('es');
  });

  it('maps Hong Kong and Macau browsers to Cantonese, other Chinese variants to Simplified', () => {
    // zh-HK is colloquial Cantonese, so Taiwan/generic Traditional get
    // zh-CN until a dedicated zh-TW file exists.
    expect(localeFromNavigator('zh-HK')).toBe('zh-HK');
    expect(localeFromNavigator('zh-MO')).toBe('zh-HK');
    expect(localeFromNavigator('zh-Hant-HK')).toBe('zh-HK');
    expect(localeFromNavigator('zh-TW')).toBe('zh-CN');
    expect(localeFromNavigator('zh-Hant-TW')).toBe('zh-CN');
    expect(localeFromNavigator('zh-SG')).toBe('zh-CN');
  });

  it('falls back to English for anything else', () => {
    expect(localeFromNavigator('it-IT')).toBe(DEFAULT_LOCALE);
    expect(localeFromNavigator('')).toBe(DEFAULT_LOCALE);
  });

  it('resolves Japanese locales to ja', () => {
    expect(localeFromNavigator('ja-JP')).toBe('ja');
  });

  it('resolves Turkish locales to tr', () => {
    expect(localeFromNavigator('tr-TR')).toBe('tr');
  });

  it('resolves French locales to fr', () => {
    expect(localeFromNavigator('fr-FR')).toBe('fr');
    expect(localeFromNavigator('fr-MA')).toBe('fr');
  });
});

describe('translate', () => {
  const messages = { a: { b: 'Hallo {{name}}' } };
  const fallback = { a: { b: 'Hello {{name}}' }, only: 'English only' };

  it('looks up nested keys and interpolates variables', () => {
    expect(translate(messages, fallback, 'a.b', { name: 'Ada' })).toBe(
      'Hallo Ada',
    );
  });

  it('falls back to English for keys missing in the active locale', () => {
    expect(translate(messages, fallback, 'only')).toBe('English only');
  });

  it('returns the key itself when no language has it, never a blank string', () => {
    expect(translate(messages, fallback, 'nope.missing')).toBe('nope.missing');
  });

  it('leaves unknown placeholders untouched', () => {
    expect(translate(messages, fallback, 'a.b', {})).toBe('Hallo {{name}}');
  });
});

describe('messagesFor / dirFor', () => {
  it('returns the messages and direction of a shipped locale', () => {
    expect(messagesFor('de')).toBe(LOCALES.find((l) => l.id === 'de').messages);
    expect(dirFor('de')).toBe('ltr');
  });

  it('falls back to English for unknown ids', () => {
    expect(messagesFor('klingon')).toBe(en);
    expect(dirFor('klingon')).toBe('ltr');
  });
});

// Regression: a failed account save must not silently drop the new language
// on reload. The provider used to always prefer user.preferences.language
// over localStorage, so a stale account preference clobbered the device-only
// choice that the error message promises to keep.
jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockUser, refreshUser: mockRefreshUser }),
}));

import { act, render, screen } from '@testing-library/react';
import {
  I18nProvider,
  useI18n,
  PENDING_LANGUAGE_STORAGE_KEY,
} from '@/context/I18nContext';

let mockUser;
const mockRefreshUser = jest.fn(async () => {});

const Probe = () => {
  const { locale, setLocale } = useI18n();
  return (
    <div>
      <span data-testid="locale">{locale}</span>
      <button onClick={() => setLocale('es')}>es</button>
    </div>
  );
};

describe('I18nProvider device-only fallback', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    mockUser = { id: 'u1', preferences: { language: 'de' } };
    mockRefreshUser.mockClear();
    global.fetch = jest.fn();
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  it('keeps the new language across a reload when the account save fails', async () => {
    global.fetch.mockResolvedValue({ ok: false });

    // 1+2: signed in with a saved preference; the save fails.
    const first = render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('locale').textContent).toBe('de');

    await act(async () => {
      screen.getByText('es').click();
    });
    expect(screen.getByTestId('locale').textContent).toBe('es');
    expect(window.localStorage.getItem(PENDING_LANGUAGE_STORAGE_KEY)).toBe(
      'es',
    );
    first.unmount();

    // 3+4: reload with the account preference still stale: the device-only
    // choice wins.
    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('locale').textContent).toBe('es');
  });

  it('clears the pending override once the account save succeeds', async () => {
    global.fetch.mockResolvedValue({ ok: true });

    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );
    await act(async () => {
      screen.getByText('es').click();
    });

    expect(global.fetch).toHaveBeenCalledWith(
      '/api/users/preferences',
      expect.objectContaining({
        body: JSON.stringify({ preferences: { language: 'es' } }),
      }),
    );
    expect(
      window.localStorage.getItem(PENDING_LANGUAGE_STORAGE_KEY),
    ).toBeNull();
    expect(mockRefreshUser).toHaveBeenCalled();
  });

  it('lets a signed-out choice replace a leftover pending override', async () => {
    // A failed save left es behind as the device-only override.
    window.localStorage.setItem(PENDING_LANGUAGE_STORAGE_KEY, 'es');
    mockUser = null;
    const DeProbe = () => {
      const { locale, setLocale } = useI18n();
      return (
        <div>
          <span data-testid="locale">{locale}</span>
          <button onClick={() => setLocale('de')}>de</button>
        </div>
      );
    };

    const first = render(
      <I18nProvider>
        <DeProbe />
      </I18nProvider>,
    );
    await act(async () => {
      screen.getByText('de').click();
    });
    expect(global.fetch).not.toHaveBeenCalled();
    expect(
      window.localStorage.getItem(PENDING_LANGUAGE_STORAGE_KEY),
    ).toBeNull();
    first.unmount();

    // After a reload the signed-out choice sticks.
    render(
      <I18nProvider>
        <DeProbe />
      </I18nProvider>,
    );
    expect(screen.getByTestId('locale').textContent).toBe('de');
  });
});

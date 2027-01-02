// tests/i18n.test.js
//
// Guards the i18n layer (#100): locale files must stay in key-parity with
// en.json so no language renders raw keys, and the resolution/fallback
// helpers must behave for the browser languages we actually see.

import {
  DEFAULT_LOCALE,
  LOCALES,
  createCountFormatter,
  dirFor,
  localeFromNavigator,
  messagesFor,
  resolveLocale,
  translate,
} from '@/lib/i18n';
import en from '@/locales/en.json';
import arMonitor from './fixtures/ar-monitor.json';

const flatten = (obj, prefix = '') =>
  Object.entries(obj).flatMap(([key, value]) =>
    value && typeof value === 'object'
      ? flatten(value, `${prefix}${key}.`)
      : [`${prefix}${key}`],
  );

// Require every English key. Only allow extra plural categories for a
// locale that uses them and a key with an existing One/Other pair.
const enKeys = flatten(en).sort();
function isExtraPlural(key, locale) {
  const match = key.match(/^(.+)(Zero|Two|Few|Many)$/);
  if (!match) return false;
  const [, base, suffix] = match;
  return (
    enKeys.includes(base + 'One') &&
    enKeys.includes(base + 'Other') &&
    new Intl.PluralRules(locale)
      .resolvedOptions()
      .pluralCategories.includes(suffix.toLowerCase())
  );
}

describe('locale files', () => {
  it('keeps English key parity apart from valid locale-specific plurals', () => {
    for (const locale of LOCALES) {
      const keys = flatten(locale.messages).filter(
        (key) => !isExtraPlural(key, locale.id),
      );
      expect(keys.sort()).toEqual(enKeys);
    }
  });

  it('rejects unsupported categories and unrelated extra keys', () => {
    expect(isExtraPlural('monitor.fileCountTwo', 'ar')).toBe(true);
    expect(isExtraPlural('monitor.fileCountTwo', 'de')).toBe(false);
    expect(isExtraPlural('monitor.typoFew', 'ar')).toBe(false);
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

  it('ships the first-rollout languages plus English, Japanese and Turkish', () => {
    expect(LOCALES.map((l) => l.id).sort()).toEqual([
      'de',
      'en',
      'es',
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
    expect(resolveLocale('fr-FR')).toBeNull();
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
    expect(localeFromNavigator('fr-FR')).toBe(DEFAULT_LOCALE);
    expect(localeFromNavigator('')).toBe(DEFAULT_LOCALE);
  });

  it('resolves Japanese locales to ja', () => {
    expect(localeFromNavigator('ja-JP')).toBe('ja');
  });

  it('resolves Turkish locales to tr', () => {
    expect(localeFromNavigator('tr-TR')).toBe('tr');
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

describe('createCountFormatter', () => {
  const countLabel = (locale, messages) =>
    createCountFormatter(locale, (key, vars) =>
      translate(messages, en, key, vars),
    );

  it.each([
    [0, 'لا ملفات في مساحة العمل'],
    [1, 'ملف واحد في مساحة العمل'],
    [2, 'ملفان في مساحة العمل'],
    [3, '# ملفات في مساحة العمل'],
    [11, '# ملفًا في مساحة العمل'],
    [100, '# ملف في مساحة العمل'],
    [103, '# ملفات في مساحة العمل'],
  ])('renders the Arabic form for %i files', (count, expected) => {
    const format = countLabel('ar-EG', arMonitor);
    expect(format('monitor.fileCount', count)).toBe(
      expected.replace('#', new Intl.NumberFormat('ar-EG').format(count)),
    );
  });

  it('uses the local Other form if a specific category is absent', () => {
    const format = countLabel('ar', {
      monitor: { fileCountOther: 'عدد الملفات: {{count}}' },
    });
    expect(format('monitor.fileCount', 2)).toBe(
      'عدد الملفات: ' + new Intl.NumberFormat('ar').format(2),
    );
  });

  it('uses the active locale for large numbers and preserves translated labels', () => {
    const format = countLabel('de', messagesFor('de'));
    expect(format('monitor.processCount', 1234)).toBe('1.234 Prozesse');
    expect(format('monitor.processCount', 1)).toBe('1 Prozess');
  });
});

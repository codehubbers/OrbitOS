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

  it('ships the four languages of the first rollout plus English', () => {
    expect(LOCALES.map((l) => l.id).sort()).toEqual([
      'de',
      'en',
      'es',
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
    expect(localeFromNavigator('ja-JP')).toBe(DEFAULT_LOCALE);
    expect(localeFromNavigator('')).toBe(DEFAULT_LOCALE);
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

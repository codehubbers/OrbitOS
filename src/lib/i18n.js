// src/lib/i18n.js
//
// Tiny dependency-free i18n core (#100). Messages live in
// src/locales/<lang>.json; this module resolves locales, looks up keys and
// interpolates {{variables}}. React wiring lives in
// src/context/I18nContext.js.

import en from '@/locales/en.json';
import de from '@/locales/de.json';
import zhCN from '@/locales/zh-CN.json';
import zhHK from '@/locales/zh-HK.json';
import es from '@/locales/es.json';
import ja from '@/locales/ja.json';
import tr from '@/locales/tr.json';

export const DEFAULT_LOCALE = 'en';

/**
 * Every shipped locale. `dir` drives document.documentElement.dir, so adding
 * an RTL language later (e.g. ar) is a one-line change here plus a JSON file.
 */
export const LOCALES = [
  { id: 'en', name: 'English', dir: 'ltr', messages: en },
  { id: 'de', name: 'Deutsch', dir: 'ltr', messages: de },
  { id: 'zh-CN', name: '简体中文', dir: 'ltr', messages: zhCN },
  { id: 'zh-HK', name: '粵語（香港）', dir: 'ltr', messages: zhHK },
  { id: 'es', name: 'Español', dir: 'ltr', messages: es },
  { id: 'ja', name: '日本語', dir: 'ltr', messages: ja },
  { id: 'tr', name: 'Türkçe', dir: 'ltr', messages: tr },
];

/**
 * Normalises a locale id ('de-DE', 'ZH-cn', ...) to a shipped locale id.
 * Returns null when nothing matches.
 */
export function resolveLocale(id) {
  if (!id || typeof id !== 'string') return null;
  const exact = LOCALES.find((l) => l.id.toLowerCase() === id.toLowerCase());
  if (exact) return exact.id;
  const base = id.split('-')[0].toLowerCase();
  const partial = LOCALES.find(
    (l) => l.id.split('-')[0].toLowerCase() === base,
  );
  return partial ? partial.id : null;
}

/**
 * Picks the shipped locale that best matches a browser language tag.
 * zh-HK/zh-MO map to our Cantonese file; every other Chinese variant,
 * including Traditional (TW/Hant), maps to zh-CN until a dedicated zh-TW
 * file exists, because the zh-HK file is colloquial Cantonese (揀, 唔到),
 * which reads wrong for Taiwan. Unknown languages fall back to en.
 */
export function localeFromNavigator(navigatorLanguage) {
  const tag = (navigatorLanguage || '').toLowerCase();
  const exact = LOCALES.find((l) => l.id.toLowerCase() === tag);
  if (exact) return exact.id;
  // Chinese needs the variant before any base-language match: HK/MO get
  // Cantonese, everything else (including TW and generic Hant) gets zh-CN.
  if (tag.startsWith('zh')) {
    return tag.includes('hk') || tag.includes('mo') ? 'zh-HK' : 'zh-CN';
  }
  return resolveLocale(navigatorLanguage) || DEFAULT_LOCALE;
}

function lookup(messages, key) {
  return key
    .split('.')
    .reduce(
      (acc, part) => (acc && typeof acc === 'object' ? acc[part] : undefined),
      messages,
    );
}

/**
 * Translates `key` using `messages`, falling back to English and finally to
 * the key itself, so a missing translation never renders blank.
 * Variables use {{handlebars}} syntax: t('taskbar.signedInAs', { name }).
 */
export function translate(messages, fallbackMessages, key, vars) {
  let value = lookup(messages, key);
  if (typeof value !== 'string') value = lookup(fallbackMessages, key);
  if (typeof value !== 'string') return key;
  if (vars) {
    value = value.replace(
      /\{\{(\w+)\}\}/g,
      (match, name) => vars[name] ?? match,
    );
  }
  return value;
}

export function messagesFor(localeId) {
  return (LOCALES.find((l) => l.id === localeId) || LOCALES[0]).messages;
}

export function dirFor(localeId) {
  return (LOCALES.find((l) => l.id === localeId) || LOCALES[0]).dir;
}

// Count keys use a CLDR suffix (e.g. fileCountTwo). Keep the existing
// Other translation when a locale doesn't supply a more specific form.
export function createCountFormatter(locale, t) {
  const rules = new Intl.PluralRules(locale);
  const numbers = new Intl.NumberFormat(locale);
  return (key, count) => {
    const category = rules.select(count);
    const suffix = category[0].toUpperCase() + category.slice(1);
    const selected = key + suffix;
    const vars = { count: numbers.format(count) };
    const label = t(selected, vars);
    return label === selected && category !== 'other'
      ? t(key + 'Other', vars)
      : label;
  };
}

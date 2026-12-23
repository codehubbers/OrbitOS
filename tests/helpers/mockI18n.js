/**
 * @fileoverview A stand-in for useI18n in component tests, backed by the real
 * locale files so the strings under test are the shipped ones.
 *
 * Use it inside the mock factory (jest only lets a factory reach variables
 * named mock*, hence the require):
 *   jest.mock('@/context/I18nContext', () =>
 *     require('./helpers/mockI18n').createI18nMock(),
 *   );
 * Pass a getter to change the language between tests.
 */

import { messagesFor, translate } from '@/lib/i18n';

export const createI18nMock = (getLocale = () => 'en') => ({
  useI18n: () => {
    const locale = getLocale();
    return {
      locale,
      t: (key, vars) =>
        translate(messagesFor(locale), messagesFor('en'), key, vars),
    };
  },
});

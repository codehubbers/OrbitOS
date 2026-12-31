/**
 * @fileoverview RTL layout and direction tests (#100)
 *
 * Verifies:
 * 1. I18nProvider sets document.documentElement.dir and context `dir` from locale metadata.
 * 2. Inherently LTR elements (URL bar, terminal, math display) keep dir="ltr",
 *    while user-authored names/titles (e.g. TextEditor filenames, profile email) use dir="auto".
 * 3. Desktop shell & app components use Tailwind logical utilities instead of physical ones
 *    outside explicitly physical coordinates (resize handles, centered overlays, numeric calc output).
 */

import fs from 'fs';
import path from 'path';
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';

let mockAuthUser = null;
let mockIncludeRtlLocale = false;

jest.mock('@/lib/i18n', () => {
  const actual = jest.requireActual('@/lib/i18n');
  const getLocales = () =>
    mockIncludeRtlLocale
      ? [
          ...actual.LOCALES,
          {
            id: 'ar',
            name: 'العربية',
            dir: 'rtl',
            messages: actual.LOCALES[0].messages,
          },
        ]
      : actual.LOCALES;

  return {
    ...actual,
    get LOCALES() {
      return getLocales();
    },
    resolveLocale: (id) => {
      if (!id || typeof id !== 'string') return null;
      const list = getLocales();
      const exact = list.find((l) => l.id.toLowerCase() === id.toLowerCase());
      if (exact) return exact.id;
      const base = id.split('-')[0].toLowerCase();
      const partial = list.find(
        (l) => l.id.split('-')[0].toLowerCase() === base,
      );
      return partial ? partial.id : null;
    },
    dirFor: (id) => {
      const list = getLocales();
      return (list.find((l) => l.id === id) || list[0]).dir;
    },
    messagesFor: (id) => {
      const list = getLocales();
      return (list.find((l) => l.id === id) || list[0]).messages;
    },
  };
});

jest.mock('@/context/AuthContext', () => ({
  useAuth: () => ({ user: mockAuthUser, refreshUser: jest.fn(async () => {}) }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    state: { activeApp: 'calculator', openApps: [] },
    dispatch: jest.fn(),
  }),
}));

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      id: 'dark',
      startMenu: 'bg-gray-900',
      text: {
        startMenu: 'text-white',
      },
      app: {
        bg: 'bg-black',
        text: 'text-white',
        text_subtle: 'text-gray-400',
        button_subtle_hover: 'hover:bg-gray-800',
        input: 'border-gray-600',
        button: 'bg-blue-600 text-white',
        toolbar: 'bg-gray-900',
        toolbarButton: 'hover:bg-gray-700',
        toolbar_button_active: 'bg-blue-600 text-white',
      },
      window: {
        header: '',
        border: 'border-white',
      },
      calculator: {
        bg: '',
        displaySubtext: '',
        historyToggle: '',
        display: '',
        displayText: '',
        memoryButton: '',
        numberButton: '',
        operatorButton: '',
        functionButton: '',
        equalsButton: '',
        historyPanel: '',
        historyTitle: '',
        historyMuted: '',
        historyAction: '',
        historyItem: '',
        historyItemHoverText: '',
        historyResult: '',
      },
    },
  }),
}));

import { I18nProvider, useI18n } from '@/context/I18nContext';
import BrowserApp from '@/pages/apps/browser';
import Terminal from '@/pages/apps/terminal';
import TextEditor from '@/pages/apps/texteditor';
import Calculator from '@/pages/apps/calculator';
import UserProfileTooltip from '@/components/UserProfileTooltip';
import TaskbarClock from '@/components/TaskbarClock';
import Calendar from '@/pages/apps/calendar';
import { Toggle } from '@/components/settings/SettingsUI';
import {
  NotificationProvider,
  useNotification,
} from '@/system/services/NotificationRegistry';
import ThemeRegistry from '@/themes/ThemeRegistry';

describe('RTL direction wiring (#100)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockAuthUser = null;
    mockIncludeRtlLocale = false;
    document.documentElement.lang = 'en';
    document.documentElement.dir = 'ltr';
  });

  it('updates document.documentElement.dir and context dir when switching between LTR and RTL locales', async () => {
    mockIncludeRtlLocale = true;
    const Probe = () => {
      const { locale, dir, setLocale } = useI18n();
      return (
        <div>
          <span data-testid="dir-state">{`${locale}:${dir}`}</span>
          <button type="button" onClick={() => setLocale('ar')}>
            ar
          </button>
          <button type="button" onClick={() => setLocale('en')}>
            en
          </button>
        </div>
      );
    };

    render(
      <I18nProvider>
        <Probe />
      </I18nProvider>,
    );

    expect(screen.getByTestId('dir-state').textContent).toBe('en:ltr');
    expect(document.documentElement.dir).toBe('ltr');

    await act(async () => {
      screen.getByRole('button', { name: 'ar' }).click();
    });

    expect(screen.getByTestId('dir-state').textContent).toBe('ar:rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.dir).toBe('rtl');

    await act(async () => {
      screen.getByRole('button', { name: 'en' }).click();
    });

    expect(screen.getByTestId('dir-state').textContent).toBe('en:ltr');
    expect(document.documentElement.lang).toBe('en');
    expect(document.documentElement.dir).toBe('ltr');
  });
});

describe('Inherently LTR elements inside RTL containers (#100)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    mockAuthUser = null;
    mockIncludeRtlLocale = false;
  });

  it('keeps the Browser address bar LTR', () => {
    render(
      <div dir="rtl">
        <I18nProvider>
          <BrowserApp />
        </I18nProvider>
      </div>,
    );
    expect(screen.getByLabelText('Address')).toHaveAttribute('dir', 'ltr');
  });

  it('keeps Terminal input and output LTR', () => {
    const { container } = render(
      <div dir="rtl">
        <I18nProvider>
          <Terminal />
        </I18nProvider>
      </div>,
    );
    const terminalRoot = container.querySelector('[dir="ltr"]');
    expect(terminalRoot).not.toBeNull();
    expect(terminalRoot).toContainElement(screen.getByRole('textbox'));
  });

  it('uses dir="auto" for TextEditor filenames and profile tooltip emails', () => {
    mockAuthUser = {
      username: 'alice',
      displayName: 'Alice',
      email: 'alice@example.com',
    };
    render(
      <div dir="rtl">
        <I18nProvider>
          <TextEditor />
          <UserProfileTooltip show={true} />
        </I18nProvider>
      </div>,
    );
    expect(screen.getByText('untitled.txt')).toHaveAttribute('dir', 'auto');
    expect(screen.getByText('alice@example.com')).toHaveAttribute(
      'dir',
      'auto',
    );
  });

  it('keeps Calculator expressions and numeric displays LTR without forcing placeholder text LTR', () => {
    render(
      <div dir="rtl">
        <I18nProvider>
          <Calculator />
        </I18nProvider>
      </div>,
    );
    const subtext = screen.getByText('Ready for a calculation');
    expect(subtext).not.toHaveAttribute('dir', 'ltr');
    expect(subtext.nextElementSibling).toHaveAttribute('dir', 'ltr');

    fireEvent.click(screen.getByRole('button', { name: '1' }));
    fireEvent.click(screen.getByRole('button', { name: '+' }));
    fireEvent.click(screen.getByRole('button', { name: '2' }));
    const expr = screen.getByText('1+2');
    expect(expr).toHaveAttribute('dir', 'ltr');
  });

  it('mirrors Toggle knob translation and Browser navigation arrows in RTL', () => {
    const { rerender } = render(
      <div dir="rtl">
        <I18nProvider>
          <Toggle checked={false} onChange={() => {}} label="Wi-Fi" />
          <BrowserApp />
        </I18nProvider>
      </div>,
    );

    const knobOff = screen
      .getByRole('switch', { name: 'Wi-Fi' })
      .querySelector('span');
    expect(knobOff.className).toContain('rtl:-translate-x-1');
    expect(
      screen.getByRole('button', { name: 'Back' }).querySelector('span')
        .className,
    ).toContain('rtl:rotate-180');
    expect(
      screen.getByRole('button', { name: 'Forward' }).querySelector('span')
        .className,
    ).toContain('rtl:rotate-180');

    rerender(
      <div dir="rtl">
        <Toggle checked={true} onChange={() => {}} label="Wi-Fi" />
      </div>,
    );
    const knobOn = screen
      .getByRole('switch', { name: 'Wi-Fi' })
      .querySelector('span');
    expect(knobOn.className).toContain('rtl:-translate-x-6');
  });

  it('uses SVG chevron icons with rtl:rotate-180 instead of Bidi-mirrored glyphs in Calendar and TaskbarClock', async () => {
    const originalFetch = global.fetch;
    global.fetch = jest.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({ events: [] }),
    }));

    try {
      await act(async () => {
        render(
          <div dir="rtl">
            <I18nProvider>
              <Calendar />
              <TaskbarClock />
            </I18nProvider>
          </div>,
        );
      });

      fireEvent.click(screen.getByTestId('clock'));

      const prevButtons = screen.getAllByRole('button', {
        name: 'Previous month',
      });
      const nextButtons = screen.getAllByRole('button', {
        name: 'Next month',
      });
      expect(prevButtons).toHaveLength(2);
      expect(nextButtons).toHaveLength(2);

      for (const btn of [...prevButtons, ...nextButtons]) {
        const icon = btn.querySelector('svg');
        expect(icon).not.toBeNull();
        expect(icon.getAttribute('class')).toContain('rtl:rotate-180');
        expect(btn.textContent).not.toMatch(/[‹›]/);
      }
    } finally {
      global.fetch = originalFetch;
    }
  });

  it('uses logical inline-end positioning and RTL-aware animations for toast notifications', () => {
    const Trigger = () => {
      const { showNotification } = useNotification();
      return (
        <button type="button" onClick={() => showNotification('Saved', 'info')}>
          Notify
        </button>
      );
    };

    render(
      <NotificationProvider>
        <Trigger />
      </NotificationProvider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Notify' }));
    const toastMessage = screen.getByText('Saved');
    const toastItem = toastMessage.closest('.orbitos-toast-enter');
    expect(toastItem).not.toBeNull();
    expect(toastItem.parentElement.style.insetInlineEnd).toBe('24px');

    ThemeRegistry.injectCSS();
    const styleEl = document.getElementById('orbitos-theme-registry-styles');
    expect(styleEl.textContent).toContain("[dir='rtl'] .orbitos-toast-enter");
    expect(styleEl.textContent).toContain(
      "[dir='rtl'] .orbitos-toast-progress",
    );
  });
});

describe('Logical CSS utility usage (#100)', () => {
  const SRC_ROOT = path.join(process.cwd(), 'src');
  const DIRECTIONAL_CLASS_RE =
    /\b(?:ml|mr|pl|pr|left|right|space-x)-\S+|\b(?:border-[lr](?:-\d+)?|rounded-[lr]-[^\s'"`]+)\b|\btext-(?:left|right)\b/;

  // Files where physical directions are intentionally preserved:
  // - Resize handles and window/viewport coordinates are physical screen axes.
  // - Centered overlays (left-1/2 -translate-x-1/2, inset/full-bleed sheets).
  // - Ambient background accents and numeric calculator displays.
  const PHYSICAL_ALLOWLIST = new Set([
    'src/components/UserProfile.js',
    'src/components/Widget.js',
    'src/pages/apps/calculator.js',
    'src/pages/auth.js',
    'src/system/components/ResizeHandle.js',
    'src/system/components/WindowGroupIndicator.js',
  ]);

  const collectJsFiles = (dir) => {
    const results = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        results.push(...collectJsFiles(fullPath));
      } else if (entry.name.endsWith('.js')) {
        results.push(fullPath);
      }
    }
    return results;
  };

  it('uses logical Tailwind utilities instead of directional physical classes in UI components', () => {
    const unexpected = [];
    for (const file of collectJsFiles(SRC_ROOT)) {
      const rel = path.relative(process.cwd(), file).replace(/\\/g, '/');
      if (PHYSICAL_ALLOWLIST.has(rel)) continue;
      const lines = fs.readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, idx) => {
        // Ignore plain JS comments (e.g. "right-click" prose)
        if (line.trim().startsWith('//')) return;
        const match = line.match(DIRECTIONAL_CLASS_RE);
        if (match) {
          unexpected.push(`${rel}:${idx + 1} (${match[0]})`);
        }
      });
    }
    expect(unexpected).toEqual([]);
  });
});

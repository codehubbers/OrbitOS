import { useTheme } from '@/context/ThemeContext';

// Class sets for the Settings screen, one per OrbitOS theme. Kept as full
// static strings so Tailwind can find every class at build time.
const PALETTES = {
  light: {
    root: 'bg-[#fafafc] text-slate-900',
    sidebar: 'bg-[#f2f1f8] border-r border-slate-200/80',
    card: 'bg-white border border-slate-200/80 shadow-sm',
    cardHover: 'hover:bg-slate-50',
    divider: 'divide-slate-100',
    muted: 'text-slate-500',
    navActive: 'bg-white text-slate-900 shadow-sm',
    navIdle: 'text-slate-600 hover:bg-white/70 hover:text-slate-900',
    navBar: 'bg-violet-600',
    accentText: 'text-violet-600',
    primary: 'bg-violet-600 hover:bg-violet-700 text-white',
    secondary:
      'bg-white border border-slate-300 hover:bg-slate-50 text-slate-800',
    danger: 'text-red-600',
    toggleOn: 'bg-violet-600 border-violet-600',
    toggleOff: 'bg-slate-200 border-slate-300',
    knob: 'bg-white',
    input:
      'bg-white border-slate-300 text-slate-900 placeholder-slate-400 focus:border-violet-500 focus:ring-2 focus:ring-violet-500/25',
    iconWrap: 'bg-violet-50 text-violet-600',
    avatar: 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-1',
    selected: 'ring-2 ring-violet-600 ring-offset-2 ring-offset-white',
    highlight: 'ring-2 ring-inset ring-violet-400',
    success: 'text-emerald-600',
    error: 'text-red-600',
  },
  dark: {
    root: 'bg-[#0f1118] text-slate-100',
    sidebar: 'bg-[#151722] border-r border-white/5',
    card: 'bg-[#1a1d29] border border-white/[0.06]',
    cardHover: 'hover:bg-[#202435]',
    divider: 'divide-white/5',
    muted: 'text-slate-400',
    navActive: 'bg-white/[0.08] text-white',
    navIdle: 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200',
    navBar: 'bg-violet-400',
    accentText: 'text-violet-300',
    primary: 'bg-violet-500 hover:bg-violet-400 text-white',
    secondary:
      'bg-white/[0.06] border border-white/10 hover:bg-white/[0.1] text-slate-100',
    danger: 'text-red-400',
    toggleOn: 'bg-violet-500 border-violet-500',
    toggleOff: 'bg-slate-700 border-slate-600',
    knob: 'bg-white',
    input:
      'bg-[#11131b] border-white/10 text-slate-100 placeholder-slate-500 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/25',
    iconWrap: 'bg-violet-500/10 text-violet-300',
    avatar: 'bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-violet-400',
    selected: 'ring-2 ring-violet-400 ring-offset-2 ring-offset-[#1a1d29]',
    highlight: 'ring-2 ring-inset ring-violet-400/70',
    success: 'text-emerald-400',
    error: 'text-red-400',
  },
  highContrast: {
    root: 'bg-black text-white',
    sidebar: 'bg-black border-r-2 border-white',
    card: 'bg-black border-2 border-white',
    cardHover: 'hover:bg-gray-900',
    divider: 'divide-white/40',
    muted: 'text-gray-200',
    navActive: 'bg-yellow-400 text-black',
    navIdle: 'text-white hover:bg-gray-900',
    navBar: 'bg-black',
    accentText: 'text-yellow-300',
    primary: 'bg-yellow-400 hover:bg-yellow-300 text-black',
    secondary:
      'bg-black border-2 border-white hover:bg-white hover:text-black text-white',
    danger: 'text-yellow-300',
    toggleOn: 'bg-yellow-400 border-yellow-400',
    toggleOff: 'bg-black border-white',
    knob: 'bg-white',
    input:
      'bg-black border-white text-white placeholder-gray-300 focus:ring-2 focus:ring-yellow-400',
    iconWrap: 'border border-white text-white',
    avatar: 'bg-yellow-400 text-black',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-yellow-400',
    selected: 'ring-4 ring-yellow-400',
    highlight: 'ring-2 ring-inset ring-yellow-400',
    success: 'text-yellow-300',
    error: 'text-yellow-300',
  },
};

export const getPalette = (themeId) => PALETTES[themeId] || PALETTES.light;

export function usePalette() {
  const { theme, currentTheme } = useTheme();
  return getPalette(currentTheme || theme?.id);
}

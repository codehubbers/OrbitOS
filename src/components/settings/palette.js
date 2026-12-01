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
  nord: {
    root: 'bg-[#2e3440] text-[#eceff4]',
    sidebar: 'bg-[#272c36] border-r border-[#3b4252]',
    card: 'bg-[#3b4252] border border-[#434c5e]',
    cardHover: 'hover:bg-[#434c5e]',
    divider: 'divide-[#434c5e]',
    muted: 'text-[#d8dee9]/75',
    navActive: 'bg-[#3b4252] text-[#eceff4]',
    navIdle: 'text-[#d8dee9] hover:bg-[#3b4252]/60 hover:text-[#eceff4]',
    navBar: 'bg-[#88c0d0]',
    accentText: 'text-[#88c0d0]',
    primary: 'bg-[#5e81ac] hover:bg-[#81a1c1] text-[#eceff4]',
    secondary:
      'bg-[#434c5e] border border-[#4c566a] hover:bg-[#4c566a] text-[#eceff4]',
    danger: 'text-[#bf616a]',
    toggleOn: 'bg-[#88c0d0] border-[#88c0d0]',
    toggleOff: 'bg-[#4c566a] border-[#4c566a]',
    knob: 'bg-[#eceff4]',
    input:
      'bg-[#2e3440] border-[#4c566a] text-[#eceff4] placeholder-[#81a1c1] focus:border-[#88c0d0] focus:ring-2 focus:ring-[#88c0d0]/25',
    iconWrap: 'bg-[#88c0d0]/10 text-[#88c0d0]',
    avatar: 'bg-gradient-to-br from-[#5e81ac] to-[#88c0d0] text-[#2e3440]',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#88c0d0]',
    selected: 'ring-2 ring-[#88c0d0] ring-offset-2 ring-offset-[#3b4252]',
    highlight: 'ring-2 ring-inset ring-[#88c0d0]/70',
    success: 'text-[#a3be8c]',
    error: 'text-[#bf616a]',
  },
  solarized: {
    root: 'bg-[#fdf6e3] text-[#073642]',
    sidebar: 'bg-[#eee8d5] border-r border-[#e4ddc8]',
    card: 'bg-[#fffbee] border border-[#e4ddc8] shadow-sm',
    cardHover: 'hover:bg-[#f5efdc]',
    divider: 'divide-[#eee8d5]',
    muted: 'text-[#536a72]',
    navActive: 'bg-[#fdf6e3] text-[#073642] shadow-sm',
    navIdle: 'text-[#586e75] hover:bg-[#fdf6e3]/70 hover:text-[#073642]',
    navBar: 'bg-[#268bd2]',
    accentText: 'text-[#268bd2]',
    primary: 'bg-[#268bd2] hover:bg-[#1f76b4] text-white',
    secondary:
      'bg-[#fdf6e3] border border-[#93a1a1] hover:bg-[#eee8d5] text-[#073642]',
    danger: 'text-[#dc322f]',
    toggleOn: 'bg-[#268bd2] border-[#268bd2]',
    toggleOff: 'bg-[#eee8d5] border-[#93a1a1]',
    knob: 'bg-white',
    input:
      'bg-[#fdf6e3] border-[#93a1a1] text-[#073642] placeholder-[#839496] focus:border-[#268bd2] focus:ring-2 focus:ring-[#268bd2]/25',
    iconWrap: 'bg-[#268bd2]/10 text-[#268bd2]',
    avatar: 'bg-gradient-to-br from-[#268bd2] to-[#2aa198] text-white',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#268bd2] focus-visible:ring-offset-1',
    selected: 'ring-2 ring-[#268bd2] ring-offset-2 ring-offset-[#fffbee]',
    highlight: 'ring-2 ring-inset ring-[#268bd2]/60',
    success: 'text-[#859900]',
    error: 'text-[#dc322f]',
  },
  dracula: {
    root: 'bg-[#282a36] text-[#f8f8f2]',
    sidebar: 'bg-[#21222c] border-r border-[#44475a]/60',
    card: 'bg-[#303241] border border-[#44475a]',
    cardHover: 'hover:bg-[#383a4a]',
    divider: 'divide-[#44475a]',
    muted: 'text-[#8b9acb]',
    navActive: 'bg-[#44475a] text-[#f8f8f2]',
    navIdle: 'text-[#c0c4d6] hover:bg-[#44475a]/50 hover:text-[#f8f8f2]',
    navBar: 'bg-[#bd93f9]',
    accentText: 'text-[#bd93f9]',
    primary: 'bg-[#bd93f9] hover:bg-[#caa8fb] text-[#282a36]',
    secondary:
      'bg-[#44475a] border border-[#6272a4]/60 hover:bg-[#4d5066] text-[#f8f8f2]',
    danger: 'text-[#ff5555]',
    toggleOn: 'bg-[#bd93f9] border-[#bd93f9]',
    toggleOff: 'bg-[#44475a] border-[#6272a4]',
    knob: 'bg-[#f8f8f2]',
    input:
      'bg-[#21222c] border-[#44475a] text-[#f8f8f2] placeholder-[#6272a4] focus:border-[#bd93f9] focus:ring-2 focus:ring-[#bd93f9]/25',
    iconWrap: 'bg-[#bd93f9]/10 text-[#bd93f9]',
    avatar: 'bg-gradient-to-br from-[#bd93f9] to-[#ff79c6] text-[#282a36]',
    focus:
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-[#bd93f9]',
    selected: 'ring-2 ring-[#bd93f9] ring-offset-2 ring-offset-[#303241]',
    highlight: 'ring-2 ring-inset ring-[#bd93f9]/70',
    success: 'text-[#50fa7b]',
    error: 'text-[#ff5555]',
  },
};

export const getPalette = (themeId) => PALETTES[themeId] || PALETTES.light;

export function usePalette() {
  const { theme, currentTheme } = useTheme();
  return getPalette(currentTheme || theme?.id);
}

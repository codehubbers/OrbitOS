import {
  ChartBarIcon,
  BellIcon,
  BugAntIcon,
  CloudIcon,
  ComputerDesktopIcon,
  CpuChipIcon,
  DocumentCheckIcon,
  HomeIcon,
  KeyIcon,
  CommandLineIcon,
  LanguageIcon,
  LockClosedIcon,
  MusicalNoteIcon,
  PaintBrushIcon,
  PauseCircleIcon,
  PhotoIcon,
  PuzzlePieceIcon,
  ShieldCheckIcon,
  SparklesIcon,
  Square2StackIcon,
  SpeakerWaveIcon,
  SwatchIcon,
  UserCircleIcon,
} from '@heroicons/react/24/outline';

// The categories in the sidebar, in order.
export const CATEGORIES = [
  {
    id: 'home',
    label: 'Home',
    icon: HomeIcon,
    description: 'An overview of your account and quick shortcuts.',
  },
  {
    id: 'personalization',
    label: 'Personalization',
    icon: PaintBrushIcon,
    description: 'Theme and wallpaper for your desktop.',
  },
  {
    id: 'accounts',
    label: 'Accounts',
    icon: UserCircleIcon,
    description: 'Your profile and how you sign in.',
  },
  {
    id: 'sound',
    label: 'Sound & notifications',
    icon: SpeakerWaveIcon,
    description: 'Startup sound and alerts.',
  },
  {
    id: 'system',
    label: 'System',
    icon: ComputerDesktopIcon,
    description: 'Saving, effects and performance.',
  },
  {
    id: 'integrations',
    label: 'Integrations',
    icon: PuzzlePieceIcon,
    description: 'Services connected to OrbitOS.',
  },
  {
    id: 'privacy',
    label: 'Privacy & security',
    icon: ShieldCheckIcon,
    description: 'What OrbitOS shares, and keeping your account safe.',
  },
];

// Every setting, so search can find it from any page.
export const SETTINGS_INDEX = [
  {
    id: 'theme',
    category: 'personalization',
    title: 'Theme',
    description: 'Light, dark or high contrast',
    keywords: 'dark mode light colors appearance contrast',
    icon: SwatchIcon,
  },
  {
    id: 'wallpaper',
    category: 'personalization',
    title: 'Wallpaper',
    description: 'Background image for your desktop',
    keywords: 'background desktop image picture',
    icon: PhotoIcon,
  },
  {
    id: 'language',
    category: 'personalization',
    title: 'Language',
    description: 'Choose the interface language',
    keywords: 'language locale translation i18n sprache idioma 语言 語言',
    icon: LanguageIcon,
  },
  {
    id: 'password',
    category: 'accounts',
    title: 'Change password',
    description: 'Update the password you sign in with',
    keywords: 'password security sign in login credentials',
    icon: KeyIcon,
  },
  {
    id: 'startup-sound',
    category: 'sound',
    title: 'Play startup sound',
    description: 'A short chime when your desktop loads',
    keywords: 'sound audio chime boot startup',
    icon: MusicalNoteIcon,
  },
  {
    id: 'notifications',
    category: 'sound',
    title: 'Notifications',
    description: 'Show alerts from apps',
    keywords: 'alerts notify popups',
    icon: BellIcon,
  },
  {
    id: 'auto-save',
    category: 'system',
    title: 'Auto save',
    description: 'Save open documents automatically',
    keywords: 'save documents files',
    icon: DocumentCheckIcon,
  },
  {
    id: 'window-animations',
    category: 'system',
    title: 'Window animations',
    description: 'Animate windows when they open, close and resize',
    keywords: 'effects motion windows',
    icon: SparklesIcon,
  },
  {
    id: 'transparency',
    category: 'system',
    title: 'Transparency effects',
    description: 'Frosted glass behind the taskbar and menus',
    keywords: 'glass blur effects',
    icon: Square2StackIcon,
  },
  {
    id: 'hardware-acceleration',
    category: 'system',
    title: 'Hardware acceleration',
    description: 'Use the GPU for smoother rendering',
    keywords: 'performance gpu speed',
    icon: CpuChipIcon,
  },
  {
    id: 'reduce-motion',
    category: 'system',
    title: 'Reduce motion',
    description: 'Fewer animations across OrbitOS',
    keywords: 'accessibility animations motion',
    icon: PauseCircleIcon,
  },
  {
    id: 'keyboard-shortcuts',
    category: 'system',
    title: 'Keyboard shortcuts',
    description: 'Window, launcher, and lock screen shortcuts',
    keywords: 'keyboard shortcuts window close minimize maximize cycle',
    icon: CommandLineIcon,
  },
  {
    id: 'google-drive',
    category: 'integrations',
    title: 'Google Drive',
    description: 'Open and save files from your Drive',
    keywords: 'cloud storage google files',
    icon: CloudIcon,
  },
  {
    id: 'lock-after',
    category: 'privacy',
    title: 'Lock after inactivity',
    description: 'Lock the screen when you have been away for a while',
    keywords: 'lock screen idle timeout inactivity away security sleep',
    icon: LockClosedIcon,
  },
  {
    id: 'analytics',
    category: 'privacy',
    title: 'Analytics',
    description: 'Share anonymous usage data',
    keywords: 'privacy tracking usage data',
    icon: ChartBarIcon,
  },
  {
    id: 'error-reporting',
    category: 'privacy',
    title: 'Error reporting',
    description: 'Send crash reports to help fix bugs',
    keywords: 'privacy crash bugs logs',
    icon: BugAntIcon,
  },
];

export const categoryById = (id) =>
  CATEGORIES.find((category) => category.id === id) || CATEGORIES[0];

// Settings whose title, description, keywords or category match every word
// of the query, in index order.
export function searchSettings(query) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return SETTINGS_INDEX.filter((setting) => {
    const haystack = [
      setting.title,
      setting.description,
      setting.keywords,
      categoryById(setting.category).label,
    ]
      .join(' ')
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

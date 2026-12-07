// Launcher provider: system commands (theme, wallpaper, lock, log out...).
//
// Titles are i18n keys; the launcher translates them. Keywords stay in
// English on purpose so "dark" or "logout" works whatever the UI language.

const commands = [
  {
    id: 'toggle-dark-mode',
    title: 'launcher.commands.toggleDarkMode',
    icon: '🌓',
    keywords: ['dark mode', 'light mode', 'theme', 'night'],
    run: ({ currentTheme, switchTheme }) =>
      switchTheme(currentTheme === 'dark' ? 'light' : 'dark'),
  },
  {
    id: 'next-wallpaper',
    title: 'launcher.commands.nextWallpaper',
    icon: '🖼️',
    keywords: ['wallpaper', 'background', 'change wallpaper'],
    run: ({ wallpaper, availableWallpapers = [], changeWallpaper }) => {
      if (!availableWallpapers.length) return;
      const i = availableWallpapers.indexOf(wallpaper);
      changeWallpaper(
        availableWallpapers[(i + 1) % availableWallpapers.length],
      );
    },
  },
  {
    id: 'lock-screen',
    title: 'launcher.commands.lock',
    icon: '🔒',
    keywords: ['lock', 'lock screen', 'away'],
    run: ({ lock }) => lock?.(),
  },
  {
    id: 'log-out',
    title: 'launcher.commands.logOut',
    icon: '🚪',
    keywords: ['log out', 'logout', 'sign out', 'signout'],
    run: ({ logout }) => logout?.(),
  },
];

/** One "Theme: <name>" command per registered theme. */
const themeCommands = (themes = []) =>
  themes.map((theme) => ({
    id: `theme-${theme.id}`,
    title: 'launcher.commands.useTheme',
    titleVars: { name: theme.name },
    icon: '🎨',
    keywords: ['theme', theme.name, theme.id],
    run: ({ switchTheme }) => switchTheme(theme.id),
  }));

const all = (ctx) => [...commands, ...themeCommands(ctx?.themes)];

const commandsProvider = {
  id: 'commands',
  label: 'launcher.groups.commands',
  weight: 0,
  search: (query, ctx) =>
    all(ctx).map((c) => ({ ...c, subtitle: 'launcher.kinds.command' })),
  restore: (saved, ctx) => {
    const command = all(ctx).find((c) => c.id === saved.id);
    return command ? { ...command, subtitle: 'launcher.kinds.command' } : null;
  },
};

export default commandsProvider;

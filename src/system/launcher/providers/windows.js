// Launcher provider: focus existing windows without opening duplicates.
const eligible = (app) => app && !app.groupId;

const toItem = (app) => ({
  id: app.id,
  title: app.name,
  subtitle: app.isMinimized
    ? 'launcher.kinds.minimizedWindow'
    : 'launcher.kinds.openWindow',
  icon: app.icon,
  keywords: [app.id, 'window', 'windows'],
  run: ({ dispatch, openApps = [] }) => {
    if (openApps.some((window) => window.id === app.id && eligible(window))) {
      dispatch({ type: 'RESTORE_APP', payload: { appId: app.id } });
    }
  },
});

const windowsProvider = {
  id: 'windows',
  label: 'launcher.groups.windows',
  weight: 35,
  search: (_query, { openApps = [] }) => openApps.filter(eligible).map(toItem),
  restore: (saved, { openApps = [] }) => {
    const app = openApps.find(
      (window) => window.id === saved.id && eligible(window),
    );
    return app ? toItem(app) : null;
  },
};

export default windowsProvider;

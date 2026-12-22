// Launcher provider: focus existing windows without opening duplicates.
function targetFor(app, { openApps = [], windowGroups = [] }) {
  if (!app || app.component === 'tab-manager') return null;
  if (!app.groupId) return app;

  const group = windowGroups.find((entry) => entry.id === app.groupId);
  if (!group?.windows?.includes(app.id)) return null;
  return openApps.find(
    (candidate) =>
      candidate.component === 'tab-manager' && candidate.groupId === group.id,
  );
}

function toItem(app, ctx) {
  const target = targetFor(app, ctx);
  if (!target) return null;

  return {
    id: app.id,
    title: app.name,
    subtitle: target.isMinimized
      ? 'launcher.kinds.minimizedWindow'
      : 'launcher.kinds.openWindow',
    icon: app.icon,
    keywords: [app.id, 'window', 'windows'],
    run: (current) => {
      // The tab may have moved or closed since the search ran.
      const live = current.openApps?.find((entry) => entry.id === app.id);
      const window = targetFor(live, current);
      if (!window) return;
      if (live.groupId) {
        current.dispatch({
          type: 'UPDATE_WINDOW_GROUP',
          payload: {
            groupId: live.groupId,
            updates: { activeWindow: live.id },
          },
        });
      }
      current.dispatch({ type: 'RESTORE_APP', payload: { appId: window.id } });
    },
  };
}

const windowsProvider = {
  id: 'windows',
  label: 'launcher.groups.windows',
  weight: 35,
  search: (_query, ctx) =>
    (ctx.openApps || []).map((app) => toItem(app, ctx)).filter(Boolean),
  restore: (saved, ctx) =>
    toItem(
      ctx.openApps?.find((app) => app.id === saved.id),
      ctx,
    ),
};

export default windowsProvider;

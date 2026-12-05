// Launcher provider: built-in and installed apps.
import AppRegistry from '@/system/services/AppRegistry';

const toItem = (app) => ({
  id: app.id,
  title: app.name,
  subtitle: 'launcher.kinds.app',
  icon: app.icon,
  keywords: [app.id, app.component].filter(Boolean),
  run: ({ dispatch }) => {
    dispatch({ type: 'OPEN_APP', payload: app });
    dispatch({ type: 'SET_ACTIVE_APP', payload: app.id });
  },
});

const appsProvider = {
  id: 'apps',
  label: 'launcher.groups.apps',
  weight: 30,
  search: () => AppRegistry.getAllApps().map(toItem),
  restore: (saved) => {
    const app = AppRegistry.getAllApps().find((a) => a.id === saved.id);
    return app ? toItem(app) : null;
  },
};

export default appsProvider;

// Built-in launcher providers (#96). To add a source, register another
// provider here (or from any module): the launcher core stays untouched.
import LauncherRegistry from './LauncherRegistry';
import appsProvider from './providers/apps';
import commandsProvider from './providers/commands';
import filesProvider from './providers/files';

for (const provider of [appsProvider, commandsProvider, filesProvider]) {
  if (!LauncherRegistry.get(provider.id)) LauncherRegistry.register(provider);
}

export default LauncherRegistry;

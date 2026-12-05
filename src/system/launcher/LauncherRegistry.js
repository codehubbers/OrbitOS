// Launcher providers (#96).
//
// A provider is a plain object:
//
//   {
//     id: 'apps',                 // unique
//     label: 'launcher.groups.apps', // i18n key (or plain text) for its results
//     weight: 0,                  // added to every score, to favour a source
//     debounceMs: 0,              // wait this long after typing (e.g. network)
//     minQueryLength: 0,          // don't search below this many characters
//     search(query, ctx) { return items },   // array or Promise of an array
//     restore(saved, ctx) { return item },   // optional: rebuild a recent item
//   }
//
// and an item is `{ id, title, subtitle?, icon?, keywords?, run(ctx) }`.
// `ctx` carries what actions need (dispatch, switchTheme, logout, an
// AbortSignal for async searches, ...). Registering a provider is all it
// takes to add a source: the launcher core never changes.

const providers = new Map();

const LauncherRegistry = {
  register(provider) {
    if (!provider || typeof provider.id !== 'string' || !provider.id) {
      throw new Error('A launcher provider needs a string id');
    }
    if (typeof provider.search !== 'function') {
      throw new Error(`Launcher provider "${provider.id}" needs search()`);
    }
    providers.set(provider.id, provider);
    return () => LauncherRegistry.unregister(provider.id);
  },

  unregister(id) {
    providers.delete(id);
  },

  get(id) {
    return providers.get(id) || null;
  },

  getAll() {
    return [...providers.values()];
  },
};

export default LauncherRegistry;

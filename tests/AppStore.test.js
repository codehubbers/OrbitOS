import { render, screen, fireEvent } from '@testing-library/react';
import AppStoreApp from '@/pages/apps/appstore';
import { fetchSession } from '@/lib/session';

jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({ theme: { app: {} } }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({ dispatch: jest.fn() }),
}));

jest.mock('@/lib/session', () => ({
  fetchSession: jest.fn().mockResolvedValue({ ok: false, user: null }),
}));

// Only the fields orbit.schema.json requires: no description, author,
// category or icon (#177).
const minimalPackage = {
  id: 'orbit-terminal',
  signature: 'orbit-signed',
  downloadUrl: 'https://example.com/app.zip',
  manifest: {
    id: 'orbit-terminal',
    name: 'Terminal',
    version: '1.0.0',
    entry: 'App.jsx',
  },
};

describe('App Store with a minimal package', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      json: () => Promise.resolve([minimalPackage]),
    });
  });

  it('renders and searches a package without description, author or icon', async () => {
    render(<AppStoreApp />);

    expect(await screen.findByText('Terminal')).toBeInTheDocument();
    expect(screen.getByText('📱')).toBeInTheDocument();

    const search = screen.getByPlaceholderText('Search apps...');
    fireEvent.change(search, { target: { value: 'term' } });
    expect(screen.getByText('Terminal')).toBeInTheDocument();

    fireEvent.change(search, { target: { value: 'nothing-matches' } });
    expect(screen.queryByText('Terminal')).not.toBeInTheDocument();
  });
});

it('goes back a page when the last app on the last page is uninstalled', async () => {
  // 7 installed apps, 6 per page.
  let installed = Array.from({ length: 7 }, (_, i) => ({ appId: `app-${i}` }));
  const packages = installed.map(({ appId }) => ({
    ...minimalPackage,
    id: appId,
    manifest: { ...minimalPackage.manifest, id: appId, name: `Name ${appId}` },
  }));
  fetchSession.mockImplementation(async () => ({
    ok: true,
    user: { installedApps: installed },
  }));
  global.fetch = jest.fn(async (url, options) => {
    if (url === '/api/apps/uninstall') {
      const { appId } = JSON.parse(options.body);
      installed = installed.filter((app) => app.appId !== appId);
    }
    return { ok: true, json: async () => packages };
  });

  render(<AppStoreApp />);
  fireEvent.click(await screen.findByRole('checkbox'));
  fireEvent.click(await screen.findByRole('button', { name: '2' }));
  expect(screen.getByText('Name app-6')).toBeInTheDocument();

  fireEvent.click(screen.getByTitle('Uninstall App'));
  expect(await screen.findByText('Name app-0')).toBeInTheDocument();
});

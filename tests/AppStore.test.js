import { render, screen, fireEvent } from '@testing-library/react';
import AppStoreApp from '@/pages/apps/appstore';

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

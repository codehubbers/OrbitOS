// #176: the Drive connection state must come from the OAuth session, not from
// the file listing route, which does not exist yet.
import { render, screen, waitFor } from '@testing-library/react';
import { DriveProvider, useDrive } from '@/context/DriveContext';
import { cacheDriveFiles, getCachedDriveFiles } from '@/lib/driveCache';

jest.mock('@/lib/driveCache', () => ({
  cacheDriveFiles: jest.fn(async () => {}),
  getCachedDriveFiles: jest.fn(async () => [
    { id: 'cached-1', name: 'cached.txt' },
  ]),
  clearDriveCache: jest.fn(async () => {}),
}));

function Probe() {
  const drive = useDrive();
  return (
    <div>
      <span data-testid="connected">{String(drive.isConnected)}</span>
      <span data-testid="available">{String(drive.isDriveFilesAvailable)}</span>
      <span data-testid="files">
        {(drive.files || []).map((file) => file.name).join(',')}
      </span>
      <span data-testid="email">{String(drive.userEmail)}</span>
    </div>
  );
}

const renderDrive = () =>
  render(
    <DriveProvider>
      <Probe />
    </DriveProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
});

it('keeps the account connected when the Drive listing route 404s', async () => {
  global.fetch = jest.fn((url) => {
    if (url === '/api/auth/google/me') {
      return Promise.resolve({
        ok: true,
        json: async () => ({ email: 'ada@example.com' }),
      });
    }
    return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
  });

  renderDrive();

  await waitFor(() =>
    expect(screen.getByTestId('connected')).toHaveTextContent('true'),
  );
  expect(screen.getByTestId('available')).toHaveTextContent('false');
  expect(screen.getByTestId('email')).toHaveTextContent('ada@example.com');
  expect(screen.getByTestId('files')).toHaveTextContent('cached.txt');
  expect(getCachedDriveFiles).toHaveBeenCalled();
  expect(cacheDriveFiles).not.toHaveBeenCalled();
});

it('disconnects only when the OAuth session is gone', async () => {
  global.fetch = jest.fn(() =>
    Promise.resolve({ ok: false, status: 401, json: async () => ({}) }),
  );

  renderDrive();

  await waitFor(() =>
    expect(screen.getByTestId('connected')).toHaveTextContent('false'),
  );
  expect(screen.getByTestId('available')).toHaveTextContent('false');
});

it('lists and caches Drive files when the route responds', async () => {
  global.fetch = jest.fn((url) => {
    if (url === '/api/auth/google/me') {
      return Promise.resolve({
        ok: true,
        json: async () => ({ email: 'ada@example.com' }),
      });
    }
    if (url === '/api/files/gdrive') {
      return Promise.resolve({
        ok: true,
        json: async () => [{ id: 'g1', name: 'drive.txt' }],
      });
    }
    return Promise.resolve({ ok: false, status: 404, json: async () => ({}) });
  });

  renderDrive();

  await waitFor(() =>
    expect(screen.getByTestId('available')).toHaveTextContent('true'),
  );
  expect(screen.getByTestId('files')).toHaveTextContent('drive.txt');
  expect(cacheDriveFiles).toHaveBeenCalledWith([
    { id: 'g1', name: 'drive.txt' },
  ]);
});

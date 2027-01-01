import { render, screen } from '@testing-library/react';
import MyApp from '@/pages/_app';

jest.mock('@/styles/globals.css', () => ({}));

const mockMotionConfig = jest.fn(({ children }) => children);

jest.mock('framer-motion', () => {
  const actual = jest.requireActual('../tests/__mocks__/framer-motion');
  return {
    ...actual,
    MotionConfig: (props) => {
      mockMotionConfig(props);
      return props.children;
    },
  };
});

jest.mock('@/context/ThemeContext', () => ({
  ThemeProvider: ({ children }) => children,
}));
jest.mock('@/context/AuthContext', () => ({
  AuthProvider: ({ children }) => children,
  useAuth: () => ({ user: null }),
}));
jest.mock('@/context/I18nContext', () => ({
  I18nProvider: ({ children }) => children,
}));
jest.mock('@/context/AppContext', () => ({
  AppProvider: ({ children }) => children,
}));
jest.mock('@/context/LockContext', () => ({
  LockProvider: ({ children }) => children,
}));
jest.mock('@/system/services/NotificationRegistry', () => ({
  NotificationProvider: ({ children }) => children,
}));
jest.mock('@/context/CollaborationContext', () => ({
  CollaborationProvider: ({ children }) => children,
}));
let mockReduceMotion = false;

jest.mock('@/context/SettingsContext', () => ({
  SettingsProvider: ({ children }) => children,
  useSettings: () => ({ reduceMotion: mockReduceMotion }),
}));
jest.mock('@/context/DriveContext', () => ({
  DriveProvider: ({ children }) => children,
}));
jest.mock('@/context/MusicContext', () => ({
  MusicProvider: ({ children }) => children,
}));
jest.mock('@/context/ContextMenuContext', () => ({
  ContextMenuProvider: ({ children }) => children,
}));
jest.mock('@/components/PwaManager', () => () => null);

describe('App reduced motion', () => {
  beforeEach(() => {
    mockMotionConfig.mockClear();
    mockReduceMotion = false;
  });

  it('wraps the application in MotionConfig reducedMotion="user" by default', () => {
    const DummyPage = () => <div>Desktop Content</div>;
    render(<MyApp Component={DummyPage} pageProps={{}} />);

    expect(screen.getByText('Desktop Content')).toBeInTheDocument();
    expect(mockMotionConfig).toHaveBeenCalledWith(
      expect.objectContaining({ reducedMotion: 'user' }),
    );
  });

  it('sets MotionConfig reducedMotion="always" when Reduce Motion is enabled', () => {
    mockReduceMotion = true;
    const DummyPage = () => <div>Desktop Content</div>;
    render(<MyApp Component={DummyPage} pageProps={{}} />);

    expect(mockMotionConfig).toHaveBeenCalledWith(
      expect.objectContaining({ reducedMotion: 'always' }),
    );
  });
});

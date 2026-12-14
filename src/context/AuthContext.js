import { createContext, useContext, useReducer, useEffect } from 'react';
import { fetchSession, clearSessionCache } from '@/lib/session';

const AuthContext = createContext();

const initialState = {
  user: null,
  isAuthenticated: false,
  isLoading: true,
  error: null,
  // True when the session check could not reach the server at all (#112):
  // the page shows the offline screen instead of sending the user to /auth.
  isOffline: false,
};

function authReducer(state, action) {
  switch (action.type) {
    case 'LOGIN_SUCCESS':
      return {
        ...state,
        user: action.payload.user,
        isAuthenticated: true,
        isLoading: false,
        error: null,
        isOffline: false,
      };
    case 'UPDATE_USER':
      return {
        ...state,
        user: action.payload,
      };
    case 'LOGOUT':
      return {
        ...state,
        user: null,
        isAuthenticated: false,
        isLoading: false,
        error: null,
      };
    case 'SET_LOADING':
      return {
        ...state,
        isLoading: action.payload,
      };
    case 'SET_OFFLINE':
      return {
        ...state,
        isOffline: action.payload,
        isLoading: false,
      };
    case 'SET_ERROR':
      return {
        ...state,
        error: action.payload,
        isLoading: false,
      };
    case 'CLEAR_ERROR':
      return {
        ...state,
        error: null,
      };
    default:
      return state;
  }
}

export function AuthProvider({ children }) {
  const [state, dispatch] = useReducer(authReducer, initialState);

  const login = async (email, password, rememberMe = false) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });

      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password, rememberMe }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Login failed');
      }

      clearSessionCache();
      dispatch({ type: 'LOGIN_SUCCESS', payload: data });
      return data;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error.message });
      throw error;
    }
  };

  const loginLocalAdmin = async () => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });
      const response = await fetch('/api/auth/local-admin', {
        method: 'POST',
        credentials: 'include',
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Local admin login failed');
      }

      clearSessionCache();
      dispatch({ type: 'LOGIN_SUCCESS', payload: data });
      return data;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error.message });
      throw error;
    }
  };

  const register = async (userData) => {
    try {
      dispatch({ type: 'SET_LOADING', payload: true });

      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(userData),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Registration failed');
      }

      clearSessionCache();
      dispatch({ type: 'LOGIN_SUCCESS', payload: data });
      return data;
    } catch (error) {
      dispatch({ type: 'SET_ERROR', payload: error.message });
      throw error;
    }
  };

  const logout = async () => {
    try {
      clearSessionCache();
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      clearSessionCache();
      try {
        if (state.user?.id) {
          localStorage.removeItem(
            `orbitos:notification-history:${state.user.id}`,
          );
        }
      } catch {
        // Storage can be unavailable on restricted browser profiles.
      }
      dispatch({ type: 'LOGOUT' });
    }
  };

  const checkAuth = async () => {
    try {
      const { ok, status, user } = await fetchSession();

      if (ok && user) {
        dispatch({ type: 'LOGIN_SUCCESS', payload: { user } });
      } else if (status === 0) {
        // fetch() threw: no network, not "logged out".
        dispatch({ type: 'SET_OFFLINE', payload: true });
      } else {
        dispatch({ type: 'SET_OFFLINE', payload: false });
      }
    } catch (error) {
      dispatch({ type: 'SET_LOADING', payload: false });
    }
  };

  const retryAuth = () => {
    dispatch({ type: 'SET_LOADING', payload: true });
    return checkAuth();
  };

  const refreshUser = async () => {
    try {
      const { ok, user } = await fetchSession({ forceRefresh: true });

      if (ok && user) {
        dispatch({ type: 'UPDATE_USER', payload: user });
      }
    } catch (error) {
      console.error('Refresh user error:', error);
    }
  };

  useEffect(() => {
    checkAuth();
  }, []);

  // Started offline: check the session again as soon as the network is back.
  useEffect(() => {
    if (!state.isOffline) return undefined;
    const onOnline = () => {
      dispatch({ type: 'SET_LOADING', payload: true });
      checkAuth();
    };
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [state.isOffline]);

  const value = {
    ...state,
    login,
    loginLocalAdmin,
    register,
    logout,
    refreshUser,
    retryAuth,
    clearError: () => dispatch({ type: 'CLEAR_ERROR' }),
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

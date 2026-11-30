import { createContext, useContext } from 'react';
import useLockScreen from '@/hooks/useLockScreen';

const LockContext = createContext();

export function LockProvider({ children, enabled = true, idleMinutes }) {
  const { locked, lock, unlock } = useLockScreen({ enabled, idleMinutes });

  return (
    <LockContext.Provider value={{ locked, lock, unlock }}>
      {children}
    </LockContext.Provider>
  );
}

export function useLock() {
  const context = useContext(LockContext);
  if (!context) {
    throw new Error('useLock must be used within LockProvider');
  }
  return context;
}

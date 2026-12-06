// templates/app-template/basic.js
// A minimal OrbitOS app template

import { useState } from 'react';
import { useTheme } from '@/context/ThemeContext';

export default function BasicApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  const [count, setCount] = useState(0);

  return (
    <div className={`flex h-full flex-col ${appTheme.bg} ${appTheme.text}`}>
      {/* Main content */}
      <div className="flex flex-1 flex-col items-center justify-center p-4">
        <h1 className="mb-4 text-2xl font-bold">My App</h1>
        <p className={`mb-4 ${appTheme.text_subtle}`}>
          Welcome to your new OrbitOS app!
        </p>

        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => setCount(count - 1)}
            className={`rounded-lg px-4 py-2 ${appTheme.toolbarButton}`}
          >
            -
          </button>

          <span className="font-mono text-3xl font-bold">{count}</span>

          <button
            type="button"
            onClick={() => setCount(count + 1)}
            className={`rounded-lg px-4 py-2 ${appTheme.toolbarButton}`}
          >
            +
          </button>
        </div>
      </div>

      {/* Status bar */}
      <div
        className={`border-t px-4 py-2 text-xs ${theme.window.border} ${appTheme.text_subtle}`}
      >
        Count: {count}
      </div>
    </div>
  );
}

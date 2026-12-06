# OrbitOS App SDK

Complete guide to building third-party apps for OrbitOS.

## Table of Contents

- [Quick Start](#quick-start)
- [App Structure](#app-structure)
- [App Registration](#app-registration)
- [Theming](#theming)
- [App Services](#app-services)
- [Best Practices](#best-practices)
- [Testing](#testing)
- [Icon Generation](#icon-generation)
- [Publishing](#publishing)

## Quick Start

### 1. Use the Starter Template

Copy the template app from `templates/app-template/`:

```bash
cp -r templates/app-template/ src/pages/apps/myapp.js
```

### 2. Register Your App

Add your app to `src/system/apps/AppRegistry.js`:

```javascript
{
  id: 'myapp',
  name: 'My App',
  icon: '/icons/apps/myapp.svg',
  component: 'myapp',
  category: 'Utilities',
  description: 'A brief description of what your app does',
  defaultWidth: 600,
  defaultHeight: 400,
}
```

### 3. Create an Icon

Use the icon generation script:

```bash
node scripts/generate-app-icons.js
```

Configure your app in the script with a palette and glyph, then run it to generate `public/icons/apps/myapp.svg`.

### 4. Test and Iterate

Run the development server and test your app:

```bash
npm run dev
```

## App Structure

### Basic App Component

Every OrbitOS app is a React component that follows this structure:

```javascript
// src/pages/apps/myapp.js
import { useState, useEffect } from 'react';
import { useTheme } from '@/context/ThemeContext';
import { useApp } from '@/context/AppContext';

export default function MyApp() {
  const { theme } = useTheme();
  const { state } = useApp();
  const appTheme = theme.app;

  // Your app state
  const [data, setData] = useState('');

  // Listen for when app becomes active
  useEffect(() => {
    if (state.activeApp === 'myapp') {
      // App is focused
    }
  }, [state.activeApp]);

  return (
    <div className={`flex h-full flex-col ${appTheme.bg} ${appTheme.text}`}>
      {/* Toolbar (optional) */}
      <div className={`flex items-center gap-2 px-3 py-2 ${appTheme.toolbar}`}>
        <button
          type="button"
          className={`rounded px-3 py-1.5 text-sm ${appTheme.toolbarButton}`}
        >
          Action
        </button>
      </div>

      {/* Main content area */}
      <div className="flex-1 overflow-auto p-4">
        <p>Your app content here</p>
      </div>

      {/* Status bar (optional) */}
      <div className={`border-t px-4 py-2 text-xs ${appTheme.text_subtle}`}>
        Status information
      </div>
    </div>
  );
}
```

### Key Principles

1. **Full-height layout**: Use `flex h-full flex-col` on the root div
2. **Theme-aware**: Always use `theme.app.*` for colors and styling
3. **Responsive**: The app runs inside a window that can be resized
4. **Accessible**: Use semantic HTML and proper ARIA labels
5. **Performance**: Clean up effects, timers, and event listeners

## App Registration

### AppRegistry Schema

Apps are registered in `src/system/apps/AppRegistry.js` with these fields:

```typescript
{
  id: string;              // Unique identifier (lowercase, no spaces)
  name: string;            // Display name
  icon: string;            // Path to icon (usually /icons/apps/[id].svg)
  component: string;       // Component key (matches filename)
  category: string;        // 'Productivity' | 'Utilities' | 'Media' | 'Development' | 'Other'
  description: string;     // Short description for App Store
  defaultWidth: number;    // Default window width in pixels
  defaultHeight: number;   // Default window height in pixels
  minWidth?: number;       // Minimum width (default: 300)
  minHeight?: number;      // Minimum height (default: 200)
  maxWidth?: number;       // Maximum width (optional)
  maxHeight?: number;      // Maximum height (optional)
  resizable?: boolean;     // Can window be resized? (default: true)
  maximizable?: boolean;   // Can window be maximized? (default: true)
}
```

### Component Mapping

The `component` field must match a key in `Desktop.js`:

```javascript
// src/components/Desktop.js
const appComponents = {
  notes: NotesApp,
  browser: BrowserApp,
  calculator: Calculator,
  myapp: MyApp, // Add your import and mapping
  // ...
};
```

## Theming

### Available Theme Properties

OrbitOS supports three built-in themes (light, dark, high-contrast). Always use theme tokens:

```javascript
const { theme } = useTheme();

// App-level theming
theme.app.bg                // Background color
theme.app.text              // Primary text color
theme.app.text_subtle       // Muted/secondary text
theme.app.toolbar           // Toolbar background
theme.app.toolbarButton     // Toolbar button styles
theme.app.border            // Border color
theme.app.hover             // Hover state
theme.app.active            // Active/selected state

// Window-level theming
theme.window.bg             // Window chrome background
theme.window.text           // Window title text
theme.window.border         // Window border
theme.window.shadow         // Window shadow

// Theme metadata
theme.id                    // 'light' | 'dark' | 'high-contrast'
theme.name                  // Display name
```

### Theme-Specific Styles

For app-specific theming (like Calculator), define a new theme section:

```javascript
// src/themes/lightTheme.js
export const lightTheme = {
  // ... existing theme
  myapp: {
    bg: 'bg-blue-50',
    primary: 'bg-blue-500 text-white',
    secondary: 'bg-gray-200 text-gray-700',
  },
};
```

Then use it in your app:

```javascript
const myAppTheme = theme.myapp;
```

### Tailwind Classes

Prefer Tailwind utility classes for consistency:

```javascript
// ✅ Good - uses Tailwind utilities
<div className="rounded-lg border border-gray-300 bg-white p-4 shadow-sm">

// ❌ Avoid - inline styles
<div style={{ borderRadius: '8px', padding: '16px' }}>
```

## App Services

### Top Bar Services

Apps can add menus to the system's top bar (like macOS menu bar):

```javascript
import { useEffect } from 'react';
import { TopBarService } from '@/system/services/TopBarService';
import { TopBarDropdownService } from '@/system/services/TopBarDropdownService';

export default function MyApp() {
  useEffect(() => {
    const topBar = new TopBarService('myapp', 'My App', '/icons/apps/myapp.svg');
    const dropdown = new TopBarDropdownService();

    dropdown.addItem({
      label: 'New File',
      shortcut: 'Ctrl+N',
      onClick: () => {
        // Handle action
      },
    });

    dropdown.addDivider();

    dropdown.addItem({
      label: 'Settings',
      onClick: () => {
        // Open settings
      },
    });

    topBar.registerDropdown('File', dropdown);

    return () => {
      topBar.unregister();
    };
  }, []);

  return <div>{/* ... */}</div>;
}
```

### Keyboard Shortcuts

Register keyboard shortcuts only when your app is active:

```javascript
useEffect(() => {
  if (state.activeApp !== 'myapp') {
    return undefined;
  }

  const handleKeyDown = (e) => {
    // Skip if user is in an input field
    if (e.target.matches('input, textarea, [contenteditable="true"]')) {
      return;
    }

    // Ctrl/Cmd + S
    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      handleSave();
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}, [state.activeApp]);
```

### Notifications

Show system notifications:

```javascript
import { NotificationService } from '@/system/services/NotificationService';

const notify = new NotificationService();

notify.show({
  id: 'unique-id',
  title: 'Success',
  message: 'File saved successfully',
  type: 'success', // 'success' | 'error' | 'warning' | 'info'
  duration: 3000,  // milliseconds, 0 for persistent
});
```

### Clipboard

Access the system clipboard:

```javascript
import { ClipboardService } from '@/system/services/ClipboardService';

const clipboard = new ClipboardService();

// Copy
await clipboard.write('Text to copy');

// Paste
const text = await clipboard.read();
```

## Best Practices

### 1. State Management

```javascript
// ✅ Use React hooks for local state
const [isOpen, setIsOpen] = useState(false);
const [data, setData] = useState([]);

// ✅ Use Context for shared state
const { theme } = useTheme();
const { state, dispatch } = useApp();

// ❌ Avoid global variables
let globalData = []; // DON'T
```

### 2. Side Effects

```javascript
// ✅ Clean up side effects
useEffect(() => {
  const timer = setInterval(() => {
    // Do something
  }, 1000);

  return () => clearInterval(timer);
}, []);

// ✅ Depend on the right values
useEffect(() => {
  fetchData(userId);
}, [userId]); // Re-run when userId changes

// ❌ Missing cleanup
useEffect(() => {
  setInterval(() => {}, 1000); // Leaks on unmount
}, []);
```

### 3. Accessibility

```javascript
// ✅ Semantic HTML
<button type="button" onClick={handleClick}>
  Save
</button>

// ✅ ARIA labels for icon buttons
<button type="button" aria-label="Close" onClick={handleClose}>
  <XIcon />
</button>

// ✅ Focus management
<input ref={inputRef} />
useEffect(() => {
  inputRef.current?.focus();
}, []);

// ❌ div as button
<div onClick={handleClick}>Click me</div> // Not keyboard accessible
```

### 4. Performance

```javascript
// ✅ Memoize expensive computations
const sortedData = useMemo(() => {
  return data.sort((a, b) => a.name.localeCompare(b.name));
}, [data]);

// ✅ Debounce rapid updates
import { useMemo } from 'react';
import { debounce } from 'lodash';

const debouncedSearch = useMemo(
  () => debounce((query) => fetchResults(query), 300),
  []
);

// ❌ Heavy computation on every render
const sortedData = data.sort(...); // Runs every render
```

### 5. Error Handling

```javascript
// ✅ Handle errors gracefully
const [error, setError] = useState(null);

const handleSave = async () => {
  try {
    await saveData(data);
    setError(null);
  } catch (err) {
    setError(err.message);
    console.error('Save failed:', err);
  }
};

// Show errors to user
{error && (
  <div role="alert" className="text-red-500">
    {error}
  </div>
)}

// ✅ FileReader error handling
reader.onerror = () => {
  alert('Failed to read file: ' + (reader.error?.message || 'Unknown error'));
};
```

## Testing

### Test Structure

Create tests in `tests/[AppName].test.js`:

```javascript
import { render, screen, fireEvent } from '@testing-library/react';
import MyApp from '@/pages/apps/myapp';

// Mock contexts
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: {
        bg: 'bg-white',
        text: 'text-black',
        toolbar: 'bg-gray-100',
        toolbarButton: 'hover:bg-gray-200',
      },
    },
  }),
}));

jest.mock('@/context/AppContext', () => ({
  useApp: () => ({
    state: { activeApp: 'myapp' },
    dispatch: jest.fn(),
  }),
}));

describe('MyApp', () => {
  it('renders without crashing', () => {
    render(<MyApp />);
    expect(screen.getByText(/my app/i)).toBeInTheDocument();
  });

  it('handles button click', () => {
    render(<MyApp />);
    const button = screen.getByRole('button', { name: /action/i });
    fireEvent.click(button);
    // Assert state change
  });

  it('responds to keyboard shortcuts', () => {
    render(<MyApp />);
    fireEvent.keyDown(window, { key: 's', ctrlKey: true });
    // Assert action was triggered
  });
});
```

### Run Tests

```bash
# Run all tests
npm test

# Run specific test file
npm test -- MyApp.test.js

# Run with coverage
npm test -- --coverage
```

### Test Coverage Goals

- ✅ Initial render and state
- ✅ User interactions (clicks, input)
- ✅ Keyboard shortcuts
- ✅ Error states
- ✅ Edge cases (empty data, long text, etc.)

## Icon Generation

### Using the Icon Script

1. Edit `scripts/generate-app-icons.js`:

```javascript
const apps = [
  // ... existing apps
  {
    name: 'My App',
    id: 'myapp',
    palette: ['#3b82f6', '#1e40af'], // Two colors: lighter, darker
    glyph: (lighter, darker) => `
      <circle cx="64" cy="64" r="40" fill="${lighter}" />
      <path d="M 64 44 L 64 84 M 44 64 L 84 64" stroke="${darker}" stroke-width="8" />
    `,
  },
];
```

2. Run the script:

```bash
node scripts/generate-app-icons.js
```

3. Icon will be generated at `public/icons/apps/myapp.svg`

### Icon Guidelines

- **Size**: 128x128px canvas
- **Style**: Flat, minimalist design
- **Colors**: Use 2 colors from your palette (lighter and darker shade)
- **Simplicity**: Clear, recognizable at small sizes
- **Consistency**: Match OrbitOS's visual language

### Manual SVG Icons

If you prefer to create manually:

```svg
<!-- public/icons/apps/myapp.svg -->
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">
  <rect width="128" height="128" rx="24" fill="#3b82f6"/>
  <path d="M 40 64 L 64 40 L 88 64 L 64 88 Z" fill="#ffffff"/>
</svg>
```

## Publishing

### For Built-in Apps

1. **Code**: Place in `src/pages/apps/[name].js`
2. **Register**: Add to `AppRegistry.js`
3. **Map**: Add to `Desktop.js` component mapping
4. **Icon**: Generate with script or create manually
5. **Tests**: Create `tests/[Name].test.js`
6. **PR**: Submit pull request to `codehubbers/OrbitOS`

### For Third-Party Packages

For external apps distributed via the App Store:

1. Create a repository following the structure in `codehubbers/OrbitOSPackages`
2. Create `manifest.json`:

```json
{
  "id": "myapp",
  "name": "My App",
  "version": "1.0.0",
  "description": "Description of your app",
  "author": "Your Name",
  "icon": "/icons/myapp.svg",
  "entrypoint": "index.js",
  "category": "Utilities"
}
```

3. Create `orbit.lock.json` with signature
4. Submit to `OrbitOSPackages` repository

> **Note**: Third-party package system is under active development. Check the [OrbitOSPackages](https://github.com/codehubbers/OrbitOSPackages) repository for the latest guidelines.

## Examples

### Complete Examples in OrbitOS

Study these apps for reference:

| App | Complexity | Features Demonstrated |
|-----|------------|----------------------|
| **Calculator** | Medium | Keyboard shortcuts, local storage, theme customization, history panel |
| **Weather** | Simple | API integration, loading states, error handling |
| **Notes** | Complex | Real-time collaboration, rich text editing, Socket.io |
| **File Manager** | Complex | API calls, file operations, modals, drag-and-drop |
| **Text Editor** | Medium | File operations, keyboard shortcuts, unsaved warnings, statistics |
| **Terminal** | Medium | Command execution, history, theme-aware colors |

### Minimal Example

See `templates/app-template/basic.js` for a minimal starting point.

### Advanced Example

See `templates/app-template/advanced.js` for an app with all features:
- Toolbar with actions
- Keyboard shortcuts
- API integration
- Local storage
- Error handling
- Tests

## Support

- **GitHub Issues**: [OrbitOS Issues](https://github.com/codehubbers/OrbitOS/issues)
- **Discussions**: [OrbitOS Discussions](https://github.com/codehubbers/OrbitOS/discussions)
- **Contributing**: See [CONTRIBUTING.md](../CONTRIBUTING.md)

## License

OrbitOS is [GPL-3.0 licensed](../LICENSE). Apps you create are your own intellectual property, but contributions to the main repository fall under the same license.

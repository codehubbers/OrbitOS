# OrbitOS App SDK

Complete guide to building third-party apps for OrbitOS.

## Table of Contents

- [Quick Start](#quick-start)
- [Package Structure](#package-structure)
- [Manifest Format](#manifest-format)
- [Building Your App](#building-your-app)
- [Development Workflow](#development-workflow)
- [Validation and Security](#validation-and-security)
- [Publishing](#publishing)
- [Built-in Apps](#built-in-apps)
- [Example App](#example-app)

## Quick Start

Build an OrbitOS app in 5 minutes:

### 1. Create Your App Directory

```bash
mkdir my-awesome-app
cd my-awesome-app
```

### 2. Create the Manifest (`orbit.json`)

```json
{
  "id": "my-awesome-app",
  "name": "My Awesome App",
  "version": "1.0.0",
  "description": "Does something awesome",
  "author": "Your Name",
  "icon": "🚀",
  "main": "App.jsx",
  "permissions": ["ui"],
  "category": "utility"
}
```

### 3. Create Your Component (`App.jsx`)

```jsx
import { useState } from 'react';

export default function App() {
  const [count, setCount] = useState(0);

  return (
    <div className="flex h-full items-center justify-center bg-blue-50 p-8">
      <div className="text-center">
        <h1 className="mb-4 text-3xl font-bold">My Awesome App</h1>
        <button
          onClick={() => setCount(count + 1)}
          className="rounded-lg bg-blue-500 px-6 py-3 text-white hover:bg-blue-600"
        >
          Clicked {count} times
        </button>
      </div>
    </div>
  );
}
```

### 4. Test in Dev Mode

```bash
# In OrbitOS root directory
npm run dev:test-unapproved
```

Your app will be loaded from the local filesystem and rendered in OrbitOS.

## Package Structure

Every OrbitOS app package has this structure:

```
my-app/
├── orbit.json    # App manifest (required)
├── App.jsx       # Main component (required)
└── README.md     # Documentation (recommended)
```

### Required Files

- **`orbit.json`**: Manifest with app metadata and permissions
- **`App.jsx`**: Main React component (or the file specified in `main`)

### File Naming

- Manifest must be named `orbit.json`
- Component file name must match the `main` field in manifest
- Use `.jsx` or `.js` extension

## Manifest Format

The `orbit.json` manifest defines your app's metadata and requirements.

### Required Fields

```json
{
  "id": "my-app",
  "name": "My App",
  "version": "1.0.0",
  "permissions": ["ui"],
  "main": "App.jsx"
}
```

| Field         | Type   | Rules                                                     | Description                          |
| ------------- | ------ | --------------------------------------------------------- | ------------------------------------ |
| `id`          | string | Lowercase, numbers, hyphens only. Pattern: `^[a-z0-9-]+$` | Unique app identifier                |
| `name`        | string | Max 50 characters                                         | Display name shown in OrbitOS        |
| `version`     | string | Semantic version: `1.0.0`                                 | Version number (major.minor.patch)   |
| `permissions` | array  | Valid values: `ui`, `storage`, `network`, `files`         | Required permissions                 |
| `main`        | string | Must exist in package                                     | Entry point file (usually `App.jsx`) |

### Optional Fields

```json
{
  "description": "A brief description of what your app does",
  "author": "Your Name",
  "icon": "🚀",
  "category": "utility",
  "size": 50000
}
```

| Field         | Type    | Rules                                                                       | Description                     |
| ------------- | ------- | --------------------------------------------------------------------------- | ------------------------------- |
| `description` | string  | Max 200 characters                                                          | Brief description for App Store |
| `author`      | string  | Max 100 characters                                                          | Your name or organization       |
| `icon`        | string  | Emoji or base64 data URL                                                    | App icon (emoji recommended)    |
| `category`    | enum    | One of: `productivity`, `utility`, `entertainment`, `development`, `system` | App category                    |
| `size`        | integer | Max 1,048,576 (1MB)                                                         | Total package size in bytes     |

### Full Example

```json
{
  "id": "task-manager",
  "name": "Task Manager",
  "version": "1.2.3",
  "description": "Manage your tasks with ease",
  "author": "Jane Developer",
  "icon": "✅",
  "main": "App.jsx",
  "permissions": ["ui", "storage"],
  "category": "productivity",
  "size": 45600
}
```

### Common Mistakes

❌ **Wrong:**

```json
{
  "id": "MyApp", // Must be lowercase
  "entrypoint": "App.jsx", // Should be "main"
  "category": "Utilities", // Must be lowercase "utility"
  "icon": "/icons/app.svg" // Must be emoji or data URL
}
```

✅ **Correct:**

```json
{
  "id": "myapp",
  "main": "App.jsx",
  "category": "utility",
  "icon": "📱"
}
```

## Building Your App

### Component Requirements

Your main component must:

1. **Export a default React component**

   ```jsx
   export default function App() {
     // Your component
   }
   ```

2. **Use functional components with hooks** (no class components)

   ```jsx
   import { useState, useEffect } from 'react';
   ```

3. **Stay under 1MB in size**
   - Keep your code concise
   - Avoid large dependencies
   - Don't inline large data files

4. **Handle its own layout**
   ```jsx
   // Use full height and handle overflow
   <div className="flex h-full flex-col overflow-auto">
   ```

### Styling

Use **Tailwind CSS** classes for styling:

```jsx
<div className="rounded-lg bg-blue-500 p-4 text-white shadow-lg">
  <h1 className="text-2xl font-bold">Hello</h1>
</div>
```

**Available Tailwind utilities:**

- Layout: `flex`, `grid`, `block`, etc.
- Spacing: `p-4`, `m-2`, `gap-3`, etc.
- Colors: `bg-blue-500`, `text-gray-700`, etc.
- Typography: `font-bold`, `text-xl`, etc.
- Borders: `rounded-lg`, `border`, etc.
- Effects: `shadow-lg`, `hover:bg-blue-600`, etc.

### State Management

Use React hooks for state:

```jsx
import { useState, useEffect } from 'react';

export default function App() {
  const [data, setData] = useState([]);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    // Load data on mount
    const saved = localStorage.getItem('myapp-data');
    if (saved) {
      setData(JSON.parse(saved));
    }
  }, []);

  return <div className="p-4">{/* Your UI */}</div>;
}
```

### Permissions

Declare what your app needs in `permissions`:

#### `ui` (Always Required)

Basic UI rendering. All apps must include this.

```json
"permissions": ["ui"]
```

#### `storage`

Access to `localStorage`:

```json
"permissions": ["ui", "storage"]
```

```jsx
// Save data
localStorage.setItem('myapp-data', JSON.stringify(data));

// Load data
const saved = localStorage.getItem('myapp-data');
```

#### `network`

Make HTTP requests with `fetch`:

```json
"permissions": ["ui", "network"]
```

```jsx
const response = await fetch('https://api.example.com/data');
const data = await response.json();
```

#### `files`

File system operations (future):

```json
"permissions": ["ui", "files"]
```

## Development Workflow

### Local Development

#### 1. Start OrbitOS in Dev Mode

```bash
# In OrbitOS repository root
npm run dev:test-unapproved
```

This runs OrbitOS with `ORBIT_DEV_MODE=true`, which:

- Enables `/api/packages/dev` endpoint
- Allows loading unsigned packages
- Skips signature verification

#### 2. Place Your App

Put your app folder anywhere accessible:

```
/path/to/my-awesome-app/
├── orbit.json
└── App.jsx
```

#### 3. Load Your App

OrbitOS loads your app via the dev API:

```
GET /api/packages/dev?path=/path/to/my-awesome-app
```

The API (`src/pages/api/packages/dev.js`):

1. Reads `orbit.json` and validates it
2. Reads the file specified in `main` (e.g., `App.jsx`)
3. Runs security validation on the code
4. Returns the app data for rendering

#### 4. See Your App

Your app appears in the OrbitOS interface and can be launched like any built-in app.

### Hot Reloading

Changes to your app files are detected automatically:

- Edit `App.jsx` → Save → App reloads
- Edit `orbit.json` → Save → Manifest reloads

### Debugging

Use browser DevTools:

```jsx
export default function App() {
  console.log('App mounted');

  const handleClick = () => {
    console.log('Button clicked');
  };

  return <button onClick={handleClick}>Click me</button>;
}
```

### Testing

Write tests for your component:

```jsx
// App.test.jsx
import { render, screen, fireEvent } from '@testing-library/react';
import App from './App';

test('renders app', () => {
  render(<App />);
  expect(screen.getByText(/my app/i)).toBeInTheDocument();
});

test('handles click', () => {
  render(<App />);
  const button = screen.getByRole('button');
  fireEvent.click(button);
  // Assert behavior
});
```

## Validation and Security

### How Validation Works

OrbitOS uses `AppValidator` (in `src/system/security/AppValidator.js`) to check packages.

### Manifest Validation

The validator checks your `orbit.json`:

✅ **Required fields present**

- `id`, `name`, `version`, `permissions`, `main`

✅ **Field formats correct**

- `id` matches pattern `^[a-z0-9-]+$`
- `version` matches pattern `^\d+\.\d+\.\d+$`

✅ **Permissions valid**

- Only allowed values: `ui`, `storage`, `network`, `files`

✅ **Category valid** (if present)

- One of: `productivity`, `utility`, `entertainment`, `development`, `system`

### Code Validation

The validator checks your component code:

✅ **Size limit**

- Must be under 1MB (1,048,576 bytes)

❌ **Dangerous patterns blocked**

- `eval()` - Code execution
- `Function()` constructor - Code execution
- `document.write()` - DOM injection
- `innerHTML =` - XSS risk
- `outerHTML =` - XSS risk

**Example:**

```jsx
// ❌ This will be rejected
const code = 'alert("hi")';
eval(code);

// ❌ This will be rejected
element.innerHTML = userInput;

// ✅ This is fine
element.textContent = userInput;
```

### Sandboxing

Apps loaded via `PackageLoader` (in `src/system/security/PackageLoader.js`) run in a restricted environment:

**Allowed:**

- React and React hooks
- Standard JavaScript (ES6+)
- Fetch API (with `network` permission)
- LocalStorage (with `storage` permission)
- Tailwind CSS classes

**Restricted:**

- Direct DOM access (`window`, `document`)
- Code evaluation (`eval`, `Function`)
- Dangerous DOM methods
- Node.js APIs

### Example Validation Errors

```
❌ Validation failed: App ID is required
❌ Invalid permission: database
❌ App code exceeds 1MB limit
❌ Dangerous code pattern detected: /eval\s*\(/
```

## Publishing

### Development vs. Production

**Development Mode** (`npm run dev:test-unapproved`):

- Loads packages from local filesystem
- Uses `/api/packages/dev` endpoint
- No signature required
- For testing only

**Production Mode** (default):

- Loads packages from approved repository
- Uses `/api/packages/approved` endpoint
- Requires `orbit-signed` signature
- For published apps only

### Publishing to App Store

1. **Prepare Your Package**
   - Ensure `orbit.json` validates against the schema
   - Test thoroughly in dev mode
   - Write clear documentation

2. **Submit to OrbitOSPackages**
   - Fork [OrbitOSPackages](https://github.com/codehubbers/OrbitOSPackages)
   - Add your app folder with:
     - `orbit.json` (manifest)
     - `App.jsx` (component)
     - `README.md` (documentation)
   - Create `orbit.lock.json` with signature (see repository guidelines)
   - Open a pull request

3. **Review Process**
   - Maintainers review your code for security and quality
   - Automated validation runs
   - Feedback provided via PR comments

4. **Approval**
   - Once approved, your app is merged
   - It becomes available via `/api/packages/approved`
   - Users can install it from the OrbitOS App Store

### Submission Checklist

- [ ] `orbit.json` validates against `orbit.schema.json`
- [ ] `App.jsx` is under 1MB
- [ ] No dangerous code patterns
- [ ] Permissions are minimal and justified
- [ ] README documents what the app does
- [ ] Tested in dev mode
- [ ] Code is clean and well-commented

## Built-in Apps

For apps that should be part of OrbitOS core (not third-party), follow a different process:

### 1. Create the Component

Place your app in `src/pages/apps/[name].js`:

```jsx
// src/pages/apps/myapp.js
import { useTheme } from '@/context/ThemeContext';

export default function MyApp() {
  const { theme } = useTheme();
  const appTheme = theme.app;

  return (
    <div className={`flex h-full flex-col ${appTheme.bg} ${appTheme.text}`}>
      {/* Your app UI */}
    </div>
  );
}
```

### 2. Register in AppRegistry

Add to `src/system/apps/AppRegistry.js`:

```javascript
{
  id: 'myapp',
  name: 'My App',
  icon: '/icons/apps/myapp.svg',
  component: 'myapp',
  category: 'Utilities',
  description: 'Does something useful',
  defaultWidth: 600,
  defaultHeight: 400,
}
```

### 3. Map in Desktop

Add to `src/components/Desktop.js`:

```javascript
import MyApp from '@/pages/apps/myapp';

const appComponents = {
  // ... existing apps
  myapp: MyApp,
};
```

### 4. Generate Icon

Add your app to `scripts/generate-app-icons.js`:

```javascript
{
  name: 'My App',
  id: 'myapp',
  palette: ['#3b82f6', '#1e40af'],
  glyph: (lighter, darker) => `
    <!-- Your SVG glyph -->
  `,
}
```

Run: `node scripts/generate-app-icons.js`

### 5. Create Tests

Create `tests/MyApp.test.js`:

```javascript
import { render, screen } from '@testing-library/react';
import MyApp from '@/pages/apps/myapp';

// Mock contexts
jest.mock('@/context/ThemeContext', () => ({
  useTheme: () => ({
    theme: {
      app: { bg: 'bg-white', text: 'text-black' },
    },
  }),
}));

describe('MyApp', () => {
  it('renders', () => {
    render(<MyApp />);
    expect(screen.getByText(/my app/i)).toBeInTheDocument();
  });
});
```

Built-in apps have access to:

- Theme system (`useTheme`)
- App context (`useApp`)
- All OrbitOS services
- Direct access to OrbitOS APIs

## Example App

See `examples/hello-orbit-app/` for a complete working example:

```
examples/hello-orbit-app/
├── orbit.json    # Valid manifest
├── App.jsx       # Working component
└── README.md     # Documentation
```

This example:

- ✅ Validates against `orbit.schema.json`
- ✅ Uses only allowed patterns
- ✅ Stays under size limits
- ✅ Includes proper documentation

To run it:

```bash
npm run dev:test-unapproved
# Load via /api/packages/dev?path=examples/hello-orbit-app
```

## API Reference

### Validation API

```javascript
import { AppValidator } from '@/system/security/AppValidator';

// Validate manifest and code
const result = AppValidator.validateApp(manifest, code);
if (result.valid) {
  console.log('App is valid');
} else {
  console.error('Validation errors:', result.errors);
}
```

### Package Loading API

```javascript
import { PackageLoader } from '@/system/security/PackageLoader';

// Load approved apps
const apps = await PackageLoader.loadApprovedApps();

// Load dev app (dev mode only)
const devApp = await PackageLoader.loadDevApp('/path/to/app');
```

### Endpoints

**Dev Mode:**

```
GET /api/packages/dev?path=/path/to/app
```

Returns:

```json
{
  "manifest": {/* orbit.json */},
  "code": "/* App.jsx contents */",
  "isDev": true
}
```

**Production:**

```
GET /api/packages/approved
```

Returns:

```json
[
  {
    "id": "app-id",
    "manifest": {/* ... */},
    "signature": "orbit-signed",
    "downloadUrl": "https://..."
  }
]
```

## Support

- **GitHub Issues**: [OrbitOS Issues](https://github.com/codehubbers/OrbitOS/issues)
- **Discussions**: [OrbitOS Discussions](https://github.com/codehubbers/OrbitOS/discussions)
- **Package Repo**: [OrbitOSPackages](https://github.com/codehubbers/OrbitOSPackages)
- **Schema**: See `orbit.schema.json` in the repository root

## License

OrbitOS is GPL-3.0 licensed. Third-party apps you create are your own intellectual property and can use any license you choose.

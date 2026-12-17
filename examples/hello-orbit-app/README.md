# Hello OrbitOS - Example App

A simple example demonstrating how to build a third-party app for OrbitOS.

## What This Example Shows

- ✅ Valid `orbit.json` manifest structure
- ✅ React component (`App.jsx`) that renders in OrbitOS
- ✅ Basic UI with state management
- ✅ Proper permissions declaration
- ✅ Category and metadata

## File Structure

```
hello-orbit-app/
├── orbit.json    # App manifest (required)
├── App.jsx       # Main component (required)
└── README.md     # Documentation
```

## Manifest (`orbit.json`)

```json
{
  "id": "hello-orbit",
  "name": "Hello OrbitOS",
  "version": "1.0.0",
  "description": "A simple example app demonstrating OrbitOS package structure",
  "author": "OrbitOS Team",
  "icon": "👋",
  "main": "App.jsx",
  "permissions": ["ui"],
  "category": "utility"
}
```

### Required Fields

- **`id`**: Unique identifier (lowercase, numbers, hyphens only)
- **`name`**: Display name (max 50 characters)
- **`version`**: Semantic version (e.g., 1.0.0)
- **`permissions`**: Array of required permissions
- **`main`**: Entry point file (usually `App.jsx`)

### Optional Fields

- **`description`**: Brief description (max 200 characters)
- **`author`**: Your name (max 100 characters)
- **`icon`**: Emoji (like `"🚀"`) or base64 data URL
- **`category`**: One of: `productivity`, `utility`, `entertainment`, `development`, `system`
- **`size`**: App size in bytes (max 1MB)

## Component (`App.jsx`)

The main component must:

- Export a default React component
- Use only React hooks (no class components)
- Stay under 1MB in size
- Avoid dangerous patterns (`eval`, `innerHTML`, etc.)

## Loading in Dev Mode

### 1. Start OrbitOS in Dev Mode

```bash
npm run dev:test-unapproved
```

This sets `ORBIT_DEV_MODE=true` and allows loading unsigned packages.

### 2. Load Your App

The app will be loaded via `/api/packages/dev?path=/path/to/hello-orbit-app`

The API will:

1. Read `orbit.json` and `App.jsx`
2. Validate the manifest against the schema
3. Check for dangerous code patterns
4. Return the app data for rendering

## Permissions

Your app declares which APIs it needs:

- **`ui`**: Basic UI rendering (always required)
- **`storage`**: LocalStorage access
- **`network`**: Fetch API for external requests
- **`files`**: File system operations

This example only needs `ui` permission.

## Validation Rules

Your app must pass validation:

✅ **Allowed:**

- React hooks (`useState`, `useEffect`, etc.)
- Standard JavaScript
- Tailwind CSS classes
- Component composition

❌ **Blocked:**

- `eval()` or `Function()` constructor
- `document.write()`
- `innerHTML` or `outerHTML`
- Code over 1MB
- Invalid permissions
- Malformed manifest

## Next Steps

1. Copy this example to start your own app
2. Modify `orbit.json` with your app details
3. Build your UI in `App.jsx`
4. Test in dev mode
5. Submit to OrbitOSPackages for approval

## Learn More

- **Full Documentation**: [docs/APP_SDK.md](../../docs/APP_SDK.md)
- **Package Schema**: [orbit.schema.json](../../orbit.schema.json)
- **Submit Packages**: [OrbitOSPackages](https://github.com/codehubbers/OrbitOSPackages)

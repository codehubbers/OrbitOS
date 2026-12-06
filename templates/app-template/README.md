# OrbitOS App Template

Starter templates for building OrbitOS applications.

## Available Templates

### 1. Basic Template (`basic.js`)

A minimal app with:
- Simple counter example
- Theme integration
- Status bar
- Clean, readable structure

**Use when:** You're starting a simple utility or learning OrbitOS app development.

### 2. Advanced Template (`advanced.js`)

A complete app demonstrating:
- State management with hooks
- LocalStorage persistence
- Keyboard shortcuts
- Toolbar with actions
- Input handling
- Error states
- Loading states
- Confirmation dialogs
- Item list with CRUD operations
- Timestamps and formatting

**Use when:** You're building a production-quality app with real features.

### 3. Test Template (`MyApp.test.js`)

Comprehensive test suite covering:
- Initial render
- User interactions
- Keyboard shortcuts
- LocalStorage persistence
- Error handling
- Edge cases

**Use when:** Creating tests for your app (which you always should!).

## Quick Start

### 1. Choose a Template

```bash
# Copy the basic template
cp templates/app-template/basic.js src/pages/apps/myapp.js

# Or copy the advanced template
cp templates/app-template/advanced.js src/pages/apps/myapp.js
```

### 2. Customize the App

Open `src/pages/apps/myapp.js` and:

1. Replace `'myapp'` with your app ID throughout
2. Update component name: `export default function MyApp()`
3. Modify the UI to match your needs
4. Add your app logic

### 3. Register Your App

Add to `src/system/apps/AppRegistry.js`:

```javascript
{
  id: 'myapp',
  name: 'My App',
  icon: '/icons/apps/myapp.svg',
  component: 'myapp',
  category: 'Utilities',
  description: 'Your app description',
  defaultWidth: 600,
  defaultHeight: 400,
}
```

Add component mapping in `src/components/Desktop.js`:

```javascript
import MyApp from '@/pages/apps/myapp';

const appComponents = {
  // ... existing apps
  myapp: MyApp,
};
```

### 4. Create an Icon

```bash
# Edit scripts/generate-app-icons.js to add your app
# Then run:
node scripts/generate-app-icons.js
```

### 5. Create Tests

```bash
# Copy test template
cp templates/app-template/MyApp.test.js tests/MyApp.test.js

# Update test to match your app
# Then run tests:
npm test -- MyApp.test.js
```

## Template Features Explained

### Theme Integration

Both templates use the theme system:

```javascript
const { theme } = useTheme();
const appTheme = theme.app;

// Use theme tokens in className
<div className={`${appTheme.bg} ${appTheme.text}`}>
```

This ensures your app respects light/dark/high-contrast themes.

### Keyboard Shortcuts

The advanced template shows how to add keyboard shortcuts:

```javascript
useEffect(() => {
  if (state.activeApp !== 'myapp') {
    return undefined; // Only listen when app is active
  }

  const handleKeyDown = (e) => {
    // Skip if user is typing in an input
    if (e.target.matches('input, textarea, [contenteditable="true"]')) {
      return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key === 's') {
      e.preventDefault();
      handleSave();
    }
  };

  window.addEventListener('keydown', handleKeyDown);
  return () => window.removeEventListener('keydown', handleKeyDown);
}, [state.activeApp, handleSave]);
```

**Key points:**
- Only listen when your app is active
- Use `e.preventDefault()` to override browser defaults
- Skip when user is in an input field
- Clean up event listener on unmount
- Use `ctrlKey || metaKey` for cross-platform (Ctrl on Windows/Linux, Cmd on Mac)

### LocalStorage Persistence

The advanced template persists data to localStorage:

```javascript
// Load on mount
useEffect(() => {
  const saved = localStorage.getItem('orbitos-myapp-data');
  if (saved) {
    setData(JSON.parse(saved));
  }
}, []);

// Save when data changes
useEffect(() => {
  if (data.length > 0) {
    localStorage.setItem('orbitos-myapp-data', JSON.stringify(data));
  }
}, [data]);
```

**Key points:**
- Namespace your keys: `'orbitos-myapp-data'`
- Always `JSON.parse()` and `JSON.stringify()`
- Wrap in try/catch for safety
- Consider debouncing saves for large datasets

### Error Handling

The advanced template shows proper error handling:

```javascript
const [error, setError] = useState(null);

const handleSave = async () => {
  try {
    await saveData(data);
    setError(null); // Clear previous errors
  } catch (err) {
    setError('Failed to save: ' + err.message);
    console.error('Save error:', err);
  }
};

// Display errors
{error && (
  <div role="alert" className="text-red-500">
    {error}
  </div>
)}
```

**Key points:**
- Use `role="alert"` for screen readers
- Clear errors on success
- Log to console for debugging
- Show user-friendly messages

### Loading States

```javascript
const [isLoading, setIsLoading] = useState(false);

const handleSave = async () => {
  setIsLoading(true);
  try {
    await saveData();
  } finally {
    setIsLoading(false); // Always clear loading state
  }
};

// Disable button while loading
<button disabled={isLoading}>
  {isLoading ? 'Saving...' : 'Save'}
</button>
```

## Common Patterns

### Confirmation Dialogs

```javascript
const handleDelete = () => {
  const confirmed = window.confirm('Are you sure?');
  if (confirmed) {
    // Delete
  }
};
```

### Notifications

```javascript
import { NotificationService } from '@/system/services/NotificationService';

const notify = new NotificationService();

notify.show({
  title: 'Success',
  message: 'File saved',
  type: 'success',
});
```

### Formatting Timestamps

```javascript
const formatTime = (isoString) => {
  return new Date(isoString).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};
```

### Disabling Buttons

```javascript
<button
  disabled={!canSave || isLoading}
  className="disabled:cursor-not-allowed disabled:opacity-40"
>
  Save
</button>
```

## Next Steps

1. Read the full [App SDK Documentation](../../docs/APP_SDK.md)
2. Study existing apps in `src/pages/apps/` for reference
3. Run `npm test` frequently to catch issues early
4. Test your app in all three themes (light, dark, high-contrast)
5. Test with different window sizes (resize, snap, maximize)

## Tips

- **Start simple**: Begin with the basic template and add features as needed
- **Test early**: Write tests as you build, not after
- **Use the theme**: Never hardcode colors; always use `theme.app.*`
- **Clean up**: Always remove event listeners, timers, and subscriptions in cleanup functions
- **Think responsive**: Your app runs in a resizable window
- **Be accessible**: Use semantic HTML, ARIA labels, and keyboard navigation
- **Handle errors**: Things go wrong; show friendly error messages

## Support

- **Full Documentation**: [docs/APP_SDK.md](../../docs/APP_SDK.md)
- **GitHub Issues**: Report bugs or ask questions
- **Example Apps**: Study `calculator.js`, `weather.js`, `notes.js`

Happy building! 🚀

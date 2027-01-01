import React, { useEffect, useState } from 'react';

// Dynamic app component for installed apps
export default function DynamicApp({ appId }) {
  const [AppComponent, setAppComponent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    const loadApp = async () => {
      try {
        // Get app code from GitHub
        const response = await fetch(
          `https://raw.githubusercontent.com/codehubbers/OrbitOSPackages/main/${appId}/App.jsx`,
        );
        // A 404 page is not app code; don't try to run it.
        if (!response.ok) {
          throw new Error(`Couldn't download the app (${response.status})`);
        }
        const appCode = await response.text();

        // Create sandboxed component
        const componentFactory = new Function(
          'React',
          `
          ${appCode}
          return App;
        `,
        );

        const Component = componentFactory(React);
        setAppComponent(() => Component);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    loadApp();
  }, [appId]);

  if (loading)
    return React.createElement(
      'div',
      { style: { padding: '20px' } },
      'Loading app...',
    );
  if (error)
    return React.createElement(
      'div',
      { style: { padding: '20px', color: 'red' } },
      `Error: ${error}`,
    );
  if (!AppComponent)
    return React.createElement(
      'div',
      { style: { padding: '20px' } },
      'App not found',
    );

  return React.createElement(AppComponent);
}

const APP_ID = /^[a-z0-9][a-z0-9._-]*$/i;
const MAX_APP_CODE_LENGTH = 1024 * 1024;
const MAX_RUNTIME_LENGTH = 1024 * 1024;
const REACT_RUNTIME_URLS = [
  'https://cdn.jsdelivr.net/npm/react@18.3.1/umd/react.production.min.js',
  'https://cdn.jsdelivr.net/npm/react-dom@18.3.1/umd/react-dom.production.min.js',
];
let reactRuntimePromise;

export function isValidAppId(appId) {
  return typeof appId === 'string' && APP_ID.test(appId);
}

export function isValidAppCode(appCode) {
  return (
    typeof appCode === 'string' && appCode.length <= MAX_APP_CODE_LENGTH
  );
}

export function loadReactRuntime() {
  if (!reactRuntimePromise) {
    reactRuntimePromise = Promise.all(
      REACT_RUNTIME_URLS.map(async (url) => {
        const response = await fetch(url);
        if (!response.ok) throw new Error('App runtime could not be loaded.');
        const source = await response.text();
        if (source.length > MAX_RUNTIME_LENGTH) {
          throw new Error('App runtime is too large.');
        }
        return source;
      }),
    ).catch((error) => {
      reactRuntimePromise = null;
      throw error;
    });
  }
  return reactRuntimePromise;
}

export function createSandboxedAppDocument(
  appCode,
  reactSource,
  reactDomSource,
) {
  if (!isValidAppCode(appCode)) {
    throw new Error('App code is invalid or exceeds 1 MB.');
  }
  if (!reactSource || !reactDomSource) {
    throw new Error('App runtime is unavailable.');
  }

  const encodedCode = JSON.stringify(encodeURIComponent(appCode));
  const encodedReact = JSON.stringify(encodeURIComponent(reactSource));
  const encodedReactDom = JSON.stringify(encodeURIComponent(reactDomSource));
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'; navigate-to 'none'">
    <style>html, body, #root { height: 100%; margin: 0; }</style>
  </head>
  <body>
    <div id="root"></div>
    <script>
      const reactSource = decodeURIComponent(${encodedReact});
      const reactDomSource = decodeURIComponent(${encodedReactDom});
      const appCode = decodeURIComponent(${encodedCode});
      const addScript = (source) => {
        const script = document.createElement('script');
        script.textContent = source;
        document.head.appendChild(script);
      };
      addScript(reactSource);
      addScript(reactDomSource);
      const appScript = document.createElement('script');
      appScript.textContent = appCode + '\\n;ReactDOM.createRoot(document.getElementById("root")).render(React.createElement(App));';
      document.body.appendChild(appScript);
    </script>
  </body>
</html>`;
}

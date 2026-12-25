import {
  createSandboxedAppDocument,
  isValidAppCode,
  isValidAppId,
} from '@/lib/sandboxedApp';

describe('sandboxed app loader', () => {
  it('accepts package ids used by the app catalog and rejects path input', () => {
    expect(isValidAppId('example-app')).toBe(true);
    expect(isValidAppId('example_app.v2')).toBe(true);
    expect(isValidAppId('../other-app')).toBe(false);
    expect(isValidAppId('')).toBe(false);
  });

  it('limits downloaded app source size', () => {
    expect(isValidAppCode('function App() {}')).toBe(true);
    expect(isValidAppCode('x'.repeat(1024 * 1024 + 1))).toBe(false);
    expect(() =>
      createSandboxedAppDocument(
        'x'.repeat(1024 * 1024 + 1),
        'React',
        'ReactDOM',
      ),
    ).toThrow('App code is invalid or exceeds 1 MB.');
  });

  it('keeps app source encoded and disables access to the parent origin', () => {
    const appCode =
      "function App() { return React.createElement('p', null, 'safe'); }";
    const document = createSandboxedAppDocument(
      appCode,
      'react-source',
      'react-dom-source',
    );

    expect(document).not.toContain(appCode);
    expect(document).toContain(encodeURIComponent(appCode));
    expect(document).toContain("connect-src 'none'");
    expect(document).toContain("script-src 'unsafe-inline'");
    expect(document).not.toContain('allow-same-origin');
  });
});

// tests/exampleManifest.test.js
// Validates that the example app manifest matches the schema

import fs from 'fs';
import path from 'path';

describe('Example App Manifest', () => {
  let schema;
  let manifest;

  beforeAll(() => {
    // Load the schema
    const schemaPath = path.join(process.cwd(), 'orbit.schema.json');
    schema = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));

    // Load the example manifest
    const manifestPath = path.join(
      process.cwd(),
      'examples/hello-orbit-app/orbit.json',
    );
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  });

  it('example manifest exists', () => {
    expect(manifest).toBeDefined();
    expect(schema).toBeDefined();
  });

  it('has all required fields', () => {
    expect(manifest.id).toBeDefined();
    expect(manifest.name).toBeDefined();
    expect(manifest.version).toBeDefined();
    expect(manifest.permissions).toBeDefined();
    expect(manifest.main).toBeDefined();
  });

  it('has valid id format', () => {
    // Must be lowercase, numbers, hyphens only
    expect(manifest.id).toMatch(/^[a-z0-9-]+$/);
  });

  it('has valid version format', () => {
    // Must be semantic version (e.g., 1.0.0)
    expect(manifest.version).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('has valid permissions', () => {
    const allowedPermissions = ['ui', 'storage', 'network', 'files'];

    expect(Array.isArray(manifest.permissions)).toBe(true);
    manifest.permissions.forEach((permission) => {
      expect(allowedPermissions).toContain(permission);
    });
  });

  it('has valid category if present', () => {
    if (manifest.category) {
      const allowedCategories = [
        'productivity',
        'utility',
        'entertainment',
        'development',
        'system',
      ];
      expect(allowedCategories).toContain(manifest.category);
    }
  });

  it('has name within length limit', () => {
    expect(manifest.name.length).toBeLessThanOrEqual(50);
  });

  it('has description within length limit if present', () => {
    if (manifest.description) {
      expect(manifest.description.length).toBeLessThanOrEqual(200);
    }
  });

  it('has author within length limit if present', () => {
    if (manifest.author) {
      expect(manifest.author.length).toBeLessThanOrEqual(100);
    }
  });

  it('references App.jsx as main file', () => {
    expect(manifest.main).toBe('App.jsx');
  });

  it('App.jsx exists', () => {
    const appPath = path.join(
      process.cwd(),
      'examples/hello-orbit-app',
      manifest.main,
    );
    expect(fs.existsSync(appPath)).toBe(true);
  });

  it('App.jsx is under 1MB', () => {
    const appPath = path.join(
      process.cwd(),
      'examples/hello-orbit-app',
      manifest.main,
    );
    const stats = fs.statSync(appPath);
    expect(stats.size).toBeLessThanOrEqual(1024 * 1024); // 1MB
  });

  it('App.jsx exports a default component', () => {
    const appPath = path.join(
      process.cwd(),
      'examples/hello-orbit-app',
      manifest.main,
    );
    const content = fs.readFileSync(appPath, 'utf8');

    // Check for default export
    expect(
      content.includes('export default') ||
        content.includes('export { App as default }'),
    ).toBe(true);
  });

  it('App.jsx does not contain dangerous patterns', () => {
    const appPath = path.join(
      process.cwd(),
      'examples/hello-orbit-app',
      manifest.main,
    );
    const content = fs.readFileSync(appPath, 'utf8');

    // Check for dangerous patterns
    expect(content).not.toMatch(/eval\s*\(/);
    expect(content).not.toMatch(/Function\s*\(/);
    expect(content).not.toMatch(/document\.write/);
    expect(content).not.toMatch(/innerHTML\s*=/);
    expect(content).not.toMatch(/outerHTML\s*=/);
  });
});

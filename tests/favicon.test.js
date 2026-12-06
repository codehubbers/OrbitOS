// Favicon and web app manifest (#154): every icon the manifest and
// _document.js point at exists and has the size it claims.

import fs from 'fs';
import path from 'path';

const root = path.join(__dirname, '..');
const pub = (p) => path.join(root, 'public', p.replace(/^\//, ''));

// Width and height from a PNG's IHDR chunk.
const pngSize = (file) => {
  const buf = fs.readFileSync(file);
  expect(buf.subarray(1, 4).toString('ascii')).toBe('PNG');
  return [buf.readUInt32BE(16), buf.readUInt32BE(20)];
};

describe('favicon assets', () => {
  const manifest = JSON.parse(fs.readFileSync(pub('site.webmanifest'), 'utf8'));
  const documentSource = fs.readFileSync(
    path.join(root, 'src/pages/_document.js'),
    'utf8',
  );

  it('has a manifest with a name, colours and an icon for each purpose', () => {
    expect(manifest.name).toBe('OrbitOS');
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i);
    const purposes = manifest.icons.map((icon) => icon.purpose);
    expect(purposes).toEqual(expect.arrayContaining(['any', 'maskable']));
  });

  it('has every manifest icon at its declared size', () => {
    for (const icon of manifest.icons) {
      const [w, h] = icon.sizes.split('x').map(Number);
      expect(pngSize(pub(icon.src))).toEqual([w, h]);
    }
  });

  it('serves every icon linked from _document.js at its declared size', () => {
    const links = [
      ...documentSource.matchAll(
        /href="([^"]+\.png)"[^>]*sizes="(\d+)x(\d+)"/g,
      ),
    ];
    expect(links.length).toBeGreaterThanOrEqual(3);
    for (const [, href, w, h] of links) {
      expect(pngSize(pub(href))).toEqual([Number(w), Number(h)]);
    }
    expect(documentSource).toContain('href="/site.webmanifest"');
    expect(documentSource).toContain('name="theme-color"');
  });

  it('has a favicon.ico with 16, 32 and 48px images', () => {
    const ico = fs.readFileSync(pub('favicon.ico'));
    expect(ico.readUInt16LE(2)).toBe(1); // type 1 = icon
    const count = ico.readUInt16LE(4);
    const sizes = Array.from({ length: count }, (_, i) => ico[6 + i * 16]);
    expect(sizes.sort((a, b) => a - b)).toEqual([16, 32, 48]);
  });

  it('keeps the SVG sources next to the exports', () => {
    for (const file of ['orbitos-logo.svg', 'orbitos-logo-16.svg']) {
      const svg = fs.readFileSync(pub(`icons/favicon/${file}`), 'utf8');
      expect(svg).toContain('<svg');
      expect(svg).toContain('aria-label="OrbitOS"');
    }
  });
});

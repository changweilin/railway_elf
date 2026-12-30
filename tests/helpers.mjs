import { expect } from '@playwright/test';

export const BASE_ORIGIN = process.env.PREVIEW_URL || `http://localhost:${process.env.PREVIEW_PORT || 4173}`;
const SAME_ORIGIN_RE = new RegExp(`^${BASE_ORIGIN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/`);

const IGNORED_CONSOLE_PATTERNS = [
  /Failed to load resource:/i,
];

// Minimal valid 1x1 transparent PNG so map tiles resolve deterministically in
// < 1ms without depending on external Carto / OpenTopoMap / ArcGIS CDNs.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const TILE_HOST_RE = /^https?:\/\/[^/]*(?:basemaps\.cartocdn\.com|tile\.opentopomap\.org|server\.arcgisonline\.com|tile\.openstreetmap\.org)\//i;

export async function mockMapTiles(page) {
  await page.route(TILE_HOST_RE, (route) =>
    route.fulfill({
      status: 200,
      contentType: 'image/png',
      body: TINY_PNG,
    }),
  );
}

export function captureErrors(page) {
  const errors = [];
  page.on('pageerror', (err) => {
    errors.push(`pageerror: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    if (IGNORED_CONSOLE_PATTERNS.some((re) => re.test(text))) return;
    errors.push(`console.error: ${text}`);
  });
  page.on('crash', () => errors.push('page crashed'));
  page.on('weberror', (err) => errors.push(`weberror: ${err.error().message}`));
  page.on('response', (resp) => {
    const status = resp.status();
    if (status < 400) return;
    const url = resp.url();
    if (!SAME_ORIGIN_RE.test(url)) return;
    errors.push(`http ${status}: ${url}`);
  });
  return errors;
}

export async function waitForAppReady(page, { requireTiles = true } = {}) {
  await expect(page.locator('#app .toolbar')).toBeVisible();
  if (requireTiles) {
    await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible();
  }
}

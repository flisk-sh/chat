// The Favicons dialog from + > Plugins, pressed in a real browser on a phone, which has no Escape key.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="red"/></svg>';

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'the Favicons dialog has a name, 44px buttons and a Close button on a phone',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      page.setDefaultTimeout(10000);
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      await page.locator('.astryx-chat-composer button').first().waitFor();
      await page.keyboard.press('Control+Shift+X');
      await page.getByLabel('Search plugins').fill('favicon');
      await page.locator('dialog[open] .plug-row').first().tap();

      const dialog = page.locator('dialog[open]').filter({ hasText: 'Generates favicon.ico' });
      await dialog.waitFor();
      await dialog.locator('input[type=file]').setInputFiles({ name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg) });
      await dialog.getByRole('button', { name: 'Download ZIP' }).waitFor();
      const heights = await dialog.getByRole('button').evaluateAll((all) => all.map((el) => el.offsetHeight));
      expect(heights.length).toBeGreaterThanOrEqual(10);
      expect(Math.min(...heights)).toBeGreaterThanOrEqual(44);
      expect(await page.getByRole('dialog', { name: 'Favicon and app icon set' }).count()).toBe(1);
      await dialog.getByRole('button', { name: 'Close', exact: true }).tap();
      await dialog.waitFor({ state: 'hidden' });
    } finally { await browser.close(); }
  },
  60000,
);

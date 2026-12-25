// A phone has no Escape key and a tap outside does not close the Plugins dialog, so it needs a Close button that a thumb can hit.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone the Plugins dialog has a name, starts in the search box, and closes with a tap on a 44px Close button',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const width of [390, 320]) {
        const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
            if (url.pathname === '/settings/data') return route.fulfill({ json: { named: true, linearOauth: true } });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        await page.locator('.astryx-chat-composer button').first().tap();
        await page.getByText('Edit photos and PDFs, and more', { exact: false }).tap();
        const dialog = page.getByRole('dialog', { name: 'Plugins' });
        await dialog.waitFor({ timeout: 5000 });
        await page.waitForFunction(() => document.activeElement?.tagName === 'INPUT', null, { timeout: 5000 });
        await dialog.getByRole('radio', { name: 'Connectors' }).tap();
        for (const target of [dialog.getByRole('button', { name: 'Close', exact: true }), dialog.getByRole('radio', { name: 'Connectors' }), dialog.getByRole('link', { name: 'Connect GitHub' })]) {
          const box = await target.boundingBox();
          expect(box.height).toBeGreaterThanOrEqual(44);
          expect(box.width).toBeGreaterThanOrEqual(44);
        }
        await dialog.getByRole('button', { name: 'Close', exact: true }).tap();
        await dialog.waitFor({ state: 'hidden', timeout: 5000 });
        await context.close();
      }
    } finally { await browser.close(); }
  },
  60000,
);

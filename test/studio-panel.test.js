// The Studio panel beside the chat: its buttons sit at the end of the bar and fit a thumb, and Escape for a menu leaves the photo being edited alone.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'Studio has 44px buttons at the end of its bar on a phone, and Escape that closes a menu does not close Studio',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const phone of [true, false]) {
        const width = phone ? 390 : 1280;
        const context = await browser.newContext({ viewport: { width, height: 800 }, hasTouch: phone, isMobile: phone });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'studio.flisk.si') return route.fulfill({ contentType: 'text/html', body: 'Studio' });
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
            if (url.pathname === '/settings/data') return route.fulfill({ json: { named: true } });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        const plus = page.locator('.astryx-chat-composer button').first();
        await plus.click();
        await page.getByText('Edit photos and PDFs, and more', { exact: false }).click();
        await page.getByRole('dialog', { name: 'Plugins' }).getByText('Crop', { exact: true }).click();
        const panel = page.getByRole('complementary', { name: 'Studio' });
        await panel.waitFor({ timeout: 5000 });
        const close = panel.getByRole('button', { name: 'Close Studio' });
        const box = await close.boundingBox();
        expect(box.x + box.width).toBeGreaterThan(width - 24);
        if (phone) {
          for (const target of [close, panel.getByRole('link', { name: 'Open in a new tab' })]) {
            const b = await target.boundingBox();
            expect(b.height).toBeGreaterThanOrEqual(44);
            expect(b.width).toBeGreaterThanOrEqual(44);
          }
          await close.tap();
        } else {
          await plus.click();
          await page.getByText('Edit photos and PDFs, and more', { exact: false }).waitFor();
          await page.keyboard.press('Escape');
          await page.getByText('Edit photos and PDFs, and more', { exact: false }).waitFor({ state: 'hidden' });
          expect(await panel.count()).toBe(1);
          await page.keyboard.press('Escape');
        }
        await panel.waitFor({ state: 'hidden', timeout: 5000 });
        await context.close();
      }
    } finally { await browser.close(); }
  },
  60000,
);

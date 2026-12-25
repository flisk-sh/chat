// The HEIC converter dialog in a real browser. Chromium cannot decode HEIC, so the decoder is a stand-in that reads PNG bytes.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone the HEIC converter keeps the newest quality, both same-named photos, and nothing after Close',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await page.addInitScript(() => {
        const real = window.createImageBitmap;
        window.waits = [];
        window.createImageBitmap = async (blob) => {
          await new Promise((done) => setTimeout(done, window.waits.shift() || 0));
          return real(new Blob([await blob.arrayBuffer()], { type: 'image/png' }));
        };
      });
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
      const png = Buffer.from(await page.evaluate(() => {
        const c = document.createElement('canvas');
        c.width = 200; c.height = 200;
        const ctx = c.getContext('2d');
        for (let i = 0; i < 40000; i++) { ctx.fillStyle = `hsl(${(i * 7919) % 360} 80% ${(i * 31) % 100}%)`; ctx.fillRect(i % 200, Math.floor(i / 200), 1, 1); }
        return c.toDataURL('image/png').split(',')[1];
      }), 'base64');
      const photo = (name) => ({ name, mimeType: 'image/heic', buffer: png });
      const dialog = page.locator('dialog[open]').filter({ hasText: 'Converts HEIC/HEIF photos' });
      const rows = dialog.getByRole('listitem');
      const openIt = async () => {
        await page.locator('.astryx-chat-composer button').first().tap();
        await page.getByText('Edit photos and PDFs, and more', { exact: false }).tap();
        await page.getByRole('dialog', { name: 'Plugins' }).locator('button').filter({ hasText: 'Convert HEIC to JPEG' }).first().tap();
        await dialog.waitFor({ timeout: 5000 });
      };
      await openIt();
      const input = dialog.locator('input[type=file]');

      await input.setInputFiles([photo('IMG_1.HEIC'), photo('IMG_1.heif')]);
      await rows.nth(1).waitFor({ timeout: 5000 });
      expect(await rows.nth(0).innerText()).toContain('IMG_1.jpg');
      expect(await rows.nth(1).innerText()).toContain('IMG_1 (2).jpg');

      await input.setInputFiles([photo('IMG_20261224_193015_family_dinner_at_home.heic')]);
      await dialog.getByRole('button', { name: 'Download', exact: true }).waitFor({ timeout: 5000 });
      const small = await dialog.locator('button').evaluateAll((all) => all.filter((b) => b.offsetHeight < 44 || b.offsetWidth < 44).map((b) => b.ariaLabel || b.innerText));
      expect(small).toEqual([]);
      const cut = await dialog.locator('button *').evaluateAll((all) => all.filter((e) => getComputedStyle(e).textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth).map((e) => e.innerText));
      expect(cut).toEqual([]);

      await page.evaluate(() => { window.waits = [1000, 0]; });
      await dialog.getByRole('radio', { name: /High/ }).tap();
      await dialog.getByRole('radio', { name: /Smaller/ }).tap();
      await page.waitForTimeout(500);
      const smaller = await rows.first().innerText();
      await page.waitForTimeout(1000);
      expect(await rows.first().innerText()).toBe(smaller);

      await page.evaluate(() => { window.waits = [600]; });
      await input.setInputFiles([photo('private.heic')]);
      await dialog.getByRole('button', { name: 'Close', exact: true }).tap();
      await dialog.waitFor({ state: 'hidden', timeout: 5000 });
      await page.waitForTimeout(900);
      await openIt();
      expect(await rows.count()).toBe(0);
    } finally { await browser.close(); }
  },
  60000,
);

import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const LINK = 'http://localhost/s/0123456789abcdef';

// The card under a published page. Open and Download were 32px high on a phone, Copy link said nothing, and Keep this page
// threw a keyboard back to the top of the page.
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'the live link card: 44px under a finger, Copy link answers, and focus stays after Keep and Stop',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
      const page = await context.newPage();
      const events = [{ type: 'site', title: 'Bakery', layout: 'landing' }, { type: 'output', published: LINK }, { type: 'answer', text: 'Ready.' }, { type: 'done', ms: 5 }];
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
          if (url.pathname === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => JSON.stringify(e) + '\n').join('') });
          if (url.pathname === '/api/keep') return route.fulfill({ json: { ok: true, kept: route.request().postDataJSON().on, until: null } });
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      await page.locator('[aria-label="Message input"]').fill('make a bakery page');
      await page.getByRole('button', { name: /^Send/ }).last().click();
      const button = (name) => page.getByRole('button', { name, exact: true });
      await button('Keep this page').waitFor();

      for (const link of [page.locator(`a[href="${LINK}"][target="_blank"]`), page.locator('a[download="index.html"]')]) {
        expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
      }

      await button('Copy link').click();
      await page.getByText('Copied', { exact: true }).first().waitFor({ timeout: 3000 });
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(LINK);

      const focused = () => page.evaluate(() => document.activeElement.textContent);
      await button('Keep this page').press('Enter');
      await button('Stop keeping').waitFor();
      expect(await focused()).toBe('Stop keeping');
      await button('Stop keeping').press('Enter');
      await button('Keep this page').waitFor();
      expect(await focused()).toBe('Keep this page');
    } finally { await browser.close(); }
  },
  60000,
);

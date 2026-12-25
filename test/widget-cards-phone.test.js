import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const events = [
  { type: 'widget', kind: 'chart', data: { type: 'line', title: 'Sales', labels: ['Mon', 'Tue', 'Wed'], series: [{ name: 'North', values: [1, 2, 3] }, { name: 'South', values: [3, 2, 1] }] } },
  { type: 'widget', kind: 'grow', data: { url: 'https://shop.example.com/', check: null, buyers: 'Small bakeries.', places: [{ name: 'Forum', url: 'https://example.com/forum' }], emails: [{ subject: 'Bread', body: 'Hello' }] } },
  { type: 'answer', text: 'Here it is.' }, { type: 'done', ms: 5 },
];

// The cards beside an answer. A tap on the chart showed its numbers only while the finger was down, Copy never said whether it
// had copied, the links were 17 to 28px high, and a screen reader could not hear which lines of the chart were hidden.
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone a tap on the chart keeps its numbers, Copy says what happened, and links in cards are 44px high',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, permissions: ['clipboard-read', 'clipboard-write'] });
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
          if (url.pathname === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => JSON.stringify(e)).join('\n') + '\n' });
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      await page.getByLabel('Message input').click();
      await page.keyboard.type('hello');
      await page.getByRole('button', { name: 'Send', exact: true }).tap();

      await page.locator('.wchart').tap();
      await page.waitForTimeout(200);
      expect(await page.locator('.wtipline').innerText()).toContain('Tue');
      const north = page.locator('.wlg').first();
      expect(await north.getAttribute('aria-pressed')).toBe('true');
      await north.tap();
      expect(await north.getAttribute('aria-pressed')).toBe('false');

      for (const h of await page.locator('.wg a').evaluateAll((a) => a.map((e) => e.getBoundingClientRect().height))) expect(h).toBeGreaterThanOrEqual(44);

      const copy = page.locator('.gacts').getByRole('button', { name: 'Copy' });
      await copy.tap();
      await page.locator('[data-toast-id]', { hasText: 'Copied' }).waitFor();
      expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Bread\n\nHello');
      await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); });
      await copy.tap();
      await page.locator('[data-toast-id]', { hasText: 'Could not copy' }).waitFor();
    } finally { await browser.close(); }
  },
  60000,
);

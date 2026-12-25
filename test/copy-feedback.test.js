// Every Copy button says what happened: "Copied", or how to copy by hand when the browser refuses the clipboard.
import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const LIVE = 'http://localhost/s/aaaaaaaaaaaa';

test.skipIf(skip)('Copy link in the page preview and Copy my task say Copied, or that the browser refused', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => {
      window.__BOOT__ = {login: 'guest', anon: true};
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async (s) => { if (window.refuse) throw new Error('refused'); window.clip = s; }}});
    });
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      if (path.startsWith('/s/')) return route.fulfill({contentType: 'text/html', body: '<h1>Page</h1>'});
      if (path === '/api/run') {
        if (route.request().postData().includes('too many')) return route.fulfill({status: 429, json: {error: 'You used all 10 free tasks today', limit: 10, resetsIn: 3000}});
        return route.fulfill({contentType: 'application/x-ndjson', body: [{type: 'site', title: 'T'}, {type: 'output', published: LIVE}, {type: 'answer', text: 'Your page is live: ' + LIVE}, {type: 'done', ms: 5}].map((x) => JSON.stringify(x)).join('\n') + '\n'});
      }
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    const toast = (text) => page.locator('[data-toast-id]').filter({hasText: text}).waitFor();
    const check = async (button, text) => {
      await page.evaluate(() => { window.refuse = false; });
      await button.click();
      await toast(/^Copied/);
      expect(await page.evaluate(() => window.clip)).toBe(text);
      await page.evaluate(() => { window.refuse = true; });
      await button.click();
      await toast('Could not copy. Select the text and press');
    };
    const say = async (text) => { const box = page.getByLabel('Message input', {exact: true}); await box.fill(text); await page.getByRole('button', {name: 'Send', exact: true}).click(); };
    await say('make a page');
    await page.getByRole('button', {name: 'Preview', exact: true}).click();
    await check(page.locator('.page-panel').getByRole('button', {name: 'Copy link'}), LIVE);
    await page.getByRole('button', {name: 'Close preview'}).click();
    await page.waitForTimeout(600); // Send ignores a press right after an answer (skipLatePress in App.jsx)
    await say('one too many');
    await check(page.getByRole('button', {name: 'Copy my task'}), 'one too many');
  } finally { await browser.close(); }
}, 60000);

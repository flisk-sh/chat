// The buttons under an answer for a picture, a video, a source and a found chat.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

test.skipIf(skip)('on a phone the buttons fit and are 44px, Copy link answers, and a picture is saved in its own shape', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const title = 'A very long title of a web page about the history of bridges and rivers in Europe and beyond';
    const events = [
      { type: 'websources', results: [{ title, url: 'https://example.com/2' }] },
      { type: 'output', stdout: 'ok', video: '/v/a.mp4' },
      { type: 'answer', text: 'Here.\n\n![a](/pic/wide.svg)\n\n![b](/pic/gone.png)' },
      { type: 'done', ms: 5 },
    ];
    await page.addInitScript(() => {
      window.__BOOT__ = { login: 'guest', anon: true };
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s) => { window.copied = s; } } });
      window.open = (u) => { window.opened = u; };
    });
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      if (path === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: events.map((e) => JSON.stringify(e)).join('\n') + '\n' });
      if (path === '/pic/wide.svg') return route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 400" width="800" height="400"><rect width="800" height="400"/></svg>' });
      if (path === '/pic/gone.png') return route.fulfill({ status: 404, contentType: 'text/plain', body: 'gone' });
      return route.fulfill({ contentType: 'application/json', body: '{}' });
    });
    await page.goto('http://media.test/');
    await page.locator('[contenteditable=true]').first().fill('hello');
    await page.getByRole('button', { name: /^Send/ }).last().click();

    for (const link of [page.getByRole('link', { name: 'Download mp4' }), page.getByRole('link', { name: title })]) {
      const box = await link.boundingBox();
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.x + box.width).toBeLessThanOrEqual(390);
    }
    await page.getByRole('button', { name: 'Copy link', exact: true }).click();
    await page.locator('[data-toast-id]').getByText('Copied').waitFor();
    expect(await page.evaluate(() => window.copied)).toBe('/v/a.mp4');

    const [saved] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save picture 1' }).click()]);
    const png = Buffer.from(await Bun.file(await saved.path()).arrayBuffer());
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1024, 512]);
    // A picture that is gone opens in a tab: its error page is not saved as a picture.
    await page.getByRole('button', { name: 'Save picture 2' }).click();
    await page.waitForFunction(() => window.opened === '/pic/gone.png');
  } finally { await browser.close(); }
}, 60000);

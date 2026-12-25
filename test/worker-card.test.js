// The card of an API running in the tab: the answer shown belongs to the last request, Cancel sends nothing, and on a phone
// every button is 44px high and inside the screen, the long browser-model button too.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

const code = `const paths = ['/slow', '/fast'];`;
// Stands in for fleet's runtime: /slow answers when the test says so, and every request is counted.
const runtime = `window.sent = [];
export const startWorker = async () => ({ fetch: async (url, init) => {
  const path = new URL(url).pathname;
  window.sent.push(init.method + ' ' + path + ' ' + (init.body || ''));
  if (path === '/slow') await new Promise((r) => { window.finishSlow = r; });
  return new Response('answer of ' + path);
} });`;
const events = [
  { type: 'worker', path: 'worker.js', code },
  { type: 'answer', text: 'Here is your API.' },
  { type: 'browseranswer', question: 'q', results: [{ title: 'T', snippet: 'S', url: 'https://example.com' }] },
  { type: 'done', ms: 5 },
].map((e) => JSON.stringify(e)).join('\n') + '\n';

test.skipIf(skip)('the API card shows the last request, Cancel sends nothing, and its buttons fit a phone', async () => {
  const browser = await chromium.launch({ executablePath, args: ['--disable-features=MacAppCodeSignClone'] });
  try {
    const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })).newPage();
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => Object.defineProperty(navigator, 'gpu', { value: {}, configurable: true }));
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script>window.__BOOT__={"login":"guest","anon":true,"pod":"http://localhost/browserpod/","inf":"https://model.invalid"}</script><script type="module" src="/app.js"></script></body></html>' });
      if (['/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path.slice(1)) });
      if (path === '/cfworker2browser/src/index.js') return route.fulfill({ contentType: 'text/javascript', body: runtime });
      if (path === '/api/run') return route.fulfill({ contentType: 'application/x-ndjson', body: events });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', { exact: true }).fill('make an api');
    await page.locator('.astryx-chat-composer button').last().click();

    const card = page.locator('.wcard'), out = card.locator('.wrout');
    await card.getByRole('button', { name: '/slow' }).click();
    await page.waitForFunction(() => window.finishSlow);
    await card.getByRole('button', { name: '/fast' }).click();
    await page.waitForFunction(() => document.querySelector('.wrout')?.textContent === 'answer of /fast');
    await page.evaluate(() => window.finishSlow());
    await page.waitForTimeout(200);
    expect(await out.textContent()).toBe('answer of /fast');

    page.on('dialog', (d) => d.dismiss());
    await card.getByRole('textbox').fill('POST /items');
    await card.getByRole('textbox').press('Enter');
    await page.waitForTimeout(200);
    expect(await page.evaluate(() => window.sent)).toEqual(['GET /slow ', 'GET /fast ']);

    const small = await page.locator('.wcard button, .banswer button').evaluateAll((all) => all.map((b) => [b.textContent, b.getBoundingClientRect()])
      .filter(([, r]) => r.height < 44 || r.left < 0 || r.right > innerWidth).map(([t]) => t));
    expect(small).toEqual([]);
    expect(await page.locator('.banswer button').count()).toBe(1);

    await page.setViewportSize({ width: 320, height: 700 });
    await page.waitForTimeout(300);
    const cut = await page.locator('.wcard, .banswer button').evaluateAll((all) => all.map((e) => e.getBoundingClientRect()).filter((r) => r.left < 0 || r.right > innerWidth).length);
    expect(cut).toBe(0);
  } finally { await browser.close(); }
}, 40000);

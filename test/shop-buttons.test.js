// The shop question card and the store dialog, pressed on a phone in a real browser on the built page.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const lines = (...events) => events.map((e) => JSON.stringify(e)).join('\n') + '\n';

test.skipIf(skip)('phone: 44px shop buttons, an old error goes when the shop is made, and a failed store check says so', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await (await browser.newContext({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true})).newPage();
    page.setDefaultTimeout(10000);
    let creates = 0;
    await page.route('**/*', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      if (path === '/api/run') return route.fulfill({contentType: 'application/x-ndjson', body: lines({type: 'shopask', spec: {name: 'Tea shop'}}, {type: 'answer', text: 'No store yet? Make a preview first.'}, {type: 'done', ms: 5})});
      if (path === '/api/shop-create') return creates++ ? route.fulfill({json: {ok: true, url: 'http://localhost/shop/1234567890abcdef', source: 'preview'}}) : route.fulfill({status: 500, body: 'down'});
      if (path === '/api/shop-store') return route.fulfill({status: 500, body: 'down'});
      return route.fulfill({json: {}});
    });
    await page.addInitScript(() => { window.__BOOT__ = {login: 'octo'}; });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', {exact: true}).tap();
    await page.keyboard.type('make a tea shop');
    await page.getByRole('button', {name: /^Send/}).first().tap();
    const height = (name) => page.getByRole('button', {name, exact: true}).evaluate((el) => el.offsetHeight); // the dialog grows as it opens, so not the drawn size
    await page.getByRole('button', {name: 'Connect now', exact: true}).tap();
    await page.getByRole('button', {name: 'Close', exact: true}).waitFor();
    for (const name of ['Make my shop with this store', 'Close']) expect(await height(name), name).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', {name: 'Close', exact: true}).tap();

    const failed = page.getByText('The shop could not be made. Try again.');
    await page.getByRole('button', {name: 'Make a preview', exact: true}).tap();
    await failed.waitFor();
    await page.getByRole('button', {name: 'Make a preview', exact: true}).tap();
    await page.getByRole('button', {name: 'Connect a store', exact: true}).waitFor();
    expect(await failed.count()).toBe(0);

    await page.getByRole('button', {name: 'Connect a store', exact: true}).tap();
    await page.getByRole('dialog').getByRole('status').filter({hasText: 'Could not reach Chat'}).waitFor();
    expect(await page.getByRole('dialog').getByText('Checking what is connected').count()).toBe(0);
    for (const name of ['Connect store', 'Disconnect store', 'Close']) expect(await height(name), name).toBeGreaterThanOrEqual(44);
  } finally { await browser.close(); }
}, 45000);

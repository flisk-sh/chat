// The Approve card in the built page: a long value stays inside a phone screen, a second press sends nothing more, and a
// lost connection leaves the button there to press again. Every request is mocked.
import {test, expect} from 'bun:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));

test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))('the Approve card fits a phone and can be pressed again after a lost connection', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true});
    let online = false, sent = 0;
    await page.route('**/*', async (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      if (path === '/api/connector') return route.fulfill({json: {ok: false, text: 'This waits for your approval.', pending: {id: 'p1', summary: 'Close Linear issue ENG-123', args: {url: 'https://example.com/' + 'a'.repeat(60)}}}});
      if (path === '/api/connectors/pending/p1/approve') {
        sent++;
        await new Promise((r) => setTimeout(r, 300));
        return online ? route.fulfill({json: {result: {}}}) : route.abort();
      }
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', {exact: true}).click();
    await page.keyboard.type('close ENG-123');
    await page.getByRole('button', {name: 'Send', exact: true}).click();
    const card = page.getByRole('group', {name: 'Waiting for your approval'});
    const button = card.getByRole('button', {name: 'Approve'});
    await button.waitFor();
    const box = await button.boundingBox();
    expect(box.x + box.width).toBeLessThanOrEqual(390);
    expect(box.height).toBeGreaterThanOrEqual(44);

    await button.focus();
    await page.keyboard.press('Enter');
    await page.keyboard.press('Enter');
    await card.getByText('Could not reach chat').waitFor();
    expect(sent).toBe(1);

    online = true;
    await page.keyboard.press('Enter');
    await card.getByText('Done.').waitFor();
    expect(sent).toBe(2);
    expect(await button.count()).toBe(0);
    expect(await card.getByRole('status').evaluate((e) => e === document.activeElement)).toBe(true);
  } finally { await browser.close(); }
}, 45000);

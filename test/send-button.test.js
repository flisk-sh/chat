// The Send button of the composer, which is Stop while an answer runs, on the built page.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
let browser;
beforeAll(async () => { if (!skip) browser = await chromium.launch({ executablePath }); });
afterAll(async () => { await browser?.close(); });

// An answer that runs until it is stopped, or a line that is down.
async function openPage({ down = false } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, colorScheme: 'light' });
  page.setDefaultTimeout(10000);
  await page.addInitScript((down) => {
    window.__BOOT__ = { login: 'guest', anon: true, theme: 'earth' };
    window.__runs = [];
    const real = window.fetch.bind(window);
    window.fetch = async (url, o = {}) => {
      if (!String(url).includes('/api/run')) return real(url, o);
      if (down) throw new TypeError('Failed to fetch');
      const run = { stopped: false };
      window.__runs.push(run);
      return new Response(new ReadableStream({ start(c) {
        c.enqueue(new TextEncoder().encode('{"type":"delta","text":"first words"}\n'));
        o.signal.addEventListener('abort', () => { run.stopped = true; c.error(new DOMException('stopped', 'AbortError')); });
      } }), { headers: { 'content-type': 'application/x-ndjson' } });
    };
  }, down);
  await page.route('**/*', (route) => {
    const path = new URL(route.request().url()).pathname;
    return ['/', '/app.js', '/app.css'].includes(path) ? route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) }) : route.fulfill({ json: {} });
  });
  await page.goto('http://localhost/');
  const box = page.getByLabel('Message input', { exact: true });
  await box.waitFor();
  const button = page.locator('.astryx-chat-send-button');
  return { page, box, button,
    // Presses the button, and presses it again as soon as it has changed.
    doublePress: () => button.evaluate(async (b) => {
      const was = b.getAttribute('aria-label');
      b.click();
      while (b.getAttribute('aria-label') === was) await new Promise(requestAnimationFrame);
      b.click();
    }),
    stopped: () => page.evaluate(() => window.__runs.map((r) => r.stopped)) };
}

test.skipIf(skip)('a double press on Send does not stop the answer, and a double press on Stop does not send the draft', async () => {
  const { page, box, button, doublePress, stopped } = await openPage();
  await box.fill('one');
  await box.press('Enter');
  await page.getByText('first words').waitFor();
  await page.waitForTimeout(700);
  await button.click();
  await page.waitForTimeout(700);
  await box.fill('two');
  await doublePress();
  await page.waitForTimeout(300);
  expect(await stopped()).toEqual([true, false]);
  await page.waitForTimeout(400);
  await box.fill('a draft');
  await doublePress();
  await page.waitForTimeout(300);
  expect(await stopped()).toEqual([true, true]);
  expect((await box.innerText()).trim()).toBe('a draft');
  await page.close();
}, 45000);

test.skipIf(skip)('a send with no connection says so', async () => {
  const { page, box } = await openPage({ down: true });
  await box.fill('hello');
  await box.press('Enter');
  await page.getByText('Could not reach Chat. Check your connection and try again.').first().waitFor();
  expect(await page.getByText('Something went wrong.').count()).toBe(0);
  await page.close();
}, 45000);

test.skipIf(skip)('the ring of keyboard focus can be seen on the dark page of a light computer', async () => {
  const { page, box, button } = await openPage();
  await box.fill('hello');
  for (let i = 0; i < 8 && !(await button.evaluate((b) => b === document.activeElement)); i++) await page.keyboard.press('Tab');
  const ring = await button.evaluate((b) => getComputedStyle(b).outlineColor);
  expect(Math.min(...ring.match(/\d+/g).slice(0, 3).map(Number))).toBeGreaterThan(200);
  await page.close();
}, 45000);

test('Stop has a name in every language that has one for Send', () => {
  for (const l of ['ar', 'da', 'de', 'es', 'fr', 'hi', 'ja', 'nl', 'tr', 'uk', 'zh']) {
    const src = readFileSync(new URL('../src/i18n-' + l + '.js', import.meta.url), 'utf8');
    expect(src).toMatch(/^ {2}['"]Send['"]: /m);
    expect(src).toMatch(/^ {2}['"]Stop['"]: ['"]\S/m);
  }
});

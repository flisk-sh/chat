// After an example chip the cursor is at the end of its words. It stayed on the chip: Enter pressed the chip again instead of
// sending, and typed words landed in front ("in BledA one-page website for my coffee shop").
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { CHIPS } from '../src/starter-chips.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

async function withPage(options, run) {
  const browser = await chromium.launch({ executablePath, args: ['--disable-features=MacAppCodeSignClone'] });
  try {
    const page = await (await browser.newContext(options)).newPage();
    page.setDefaultTimeout(10000);
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html lang="en"><head><link rel="stylesheet" href="/app.css"></head><body><div id="root"></div><script>window.__BOOT__={"login":"guest","anon":true}</script><script type="module" src="/app.js"></script></body></html>' });
      if (['/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path.slice(1)) });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await run(page, page.getByLabel('Message input', { exact: true }));
  } finally { await browser.close(); }
}

const chip = (page, c) => page.getByRole('button', { name: c.label, exact: true });
const focused = (box) => box.evaluate((el) => document.activeElement === el);

test.skipIf(skip)('words typed after an example go behind it, and Enter sends it', () => withPage({ viewport: { width: 1280, height: 800 } }, async (page, box) => {
  for (const c of CHIPS.slice(0, 3)) {
    await chip(page, c).click();
    await page.waitForTimeout(200);
    expect(await focused(box)).toBe(true);
    await page.keyboard.type(' in Bled');
    expect((await box.innerText()).trim()).toBe(c.prompt + ' in Bled');
  }
  const sent = page.waitForRequest('**/api/run');
  await page.keyboard.press('Enter');
  expect((await sent).postData()).toContain(CHIPS[2].prompt + ' in Bled');
}), 30000);

test.skipIf(skip)('on a touch screen an example fills the box and does not open the keyboard', () => withPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page, box) => {
  await chip(page, CHIPS[0]).tap();
  await page.waitForTimeout(200);
  expect((await box.innerText()).trim()).toBe(CHIPS[0].prompt);
  expect(await focused(box)).toBe(false);
}), 30000);

test.skipIf(skip)('on a phone a tapped example leaves no tooltip over the example above it', () => withPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, async (page, box) => {
  await chip(page, CHIPS[1]).tap();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => [...document.querySelectorAll('[role=tooltip]')].filter((e) => e.checkVisibility()).length)).toBe(0);
  const at = await chip(page, CHIPS[0]).boundingBox();
  await page.touchscreen.tap(at.x + at.width / 2, at.y + at.height / 2); // a finger, not locator.tap(), which waits until nothing covers it
  await page.waitForTimeout(200);
  expect((await box.innerText()).trim()).toBe(CHIPS[0].prompt);
}), 30000);

for (const [look, system] of [['earth', 'light'], ['light', 'dark'], ['earth', 'dark'], ['light', 'light']]) {
  test.skipIf(skip)(`the tooltip of an example can be read: ${look} look on a ${system} system`, () => withPage({ viewport: { width: 1280, height: 800 }, colorScheme: system }, async (page) => {
    await page.evaluate((v) => localStorage.setItem('chat_scheme', v), look);
    await page.reload();
    await page.waitForFunction((want) => document.documentElement.dataset.astryxScheme === want, look === 'light' ? 'light' : 'dark');
    await chip(page, CHIPS[1]).hover();
    const tip = page.locator('[role=tooltip]:visible');
    await tip.waitFor();
    const [words, back] = await tip.evaluate((el) => { const s = getComputedStyle(el); return [s.color, s.backgroundColor].map((c) => Number(c.match(/\d+/)[0])); });
    expect(Math.abs(words - back)).toBeGreaterThan(150);
  }), 30000);
}

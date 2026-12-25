// The look of the page ("Look of the page" in the top bar) against the look of the computer. After a reload the page lost the data-theme
// that Astryx reads, so tooltips had dark words on a dark bubble, or white on white, whenever the two looks differed.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

async function withPage(run) {
  const browser = await chromium.launch({ executablePath, args: ['--disable-features=MacAppCodeSignClone'] });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await run(page, page.getByRole('button', { name: /^Look of the page/ }));
  } finally { await browser.close(); }
}

// The words and the bubble of the open tooltip, each as a brightness from 0 to 255, and the height of its "Ctrl" key.
const tooltip = (page) => page.locator('.astryx-tooltip:popover-open').evaluate((tip) => {
  const light = (c) => { const [r, g, b] = c.match(/[\d.]+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  return { words: light(getComputedStyle(tip.querySelector('span')).color), bubble: light(getComputedStyle(tip).backgroundColor), key: tip.querySelector('kbd').getBoundingClientRect().height };
});

test.skipIf(skip)('the tooltip can be read after a reload in every look, on a light and on a dark computer', () => withPage(async (page, button) => {
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme });
    for (const look of ['earth', 'light', 'dark', 'system']) {
      await page.evaluate((v) => localStorage.setItem('chat_scheme', v), look);
      await page.mouse.move(600, 600);
      await page.reload();
      await button.hover();
      await page.locator('.astryx-tooltip:popover-open').waitFor();
      const { words, bubble, key } = await tooltip(page);
      expect({ colorScheme, look, readable: Math.abs(words - bubble) > 150 }).toEqual({ colorScheme, look, readable: true });
      // "Ctrl" stays on one line, not one letter under the other.
      expect(key).toBeLessThan(26);
    }
  }
}), 60000);

test.skipIf(skip)('each press gives the page the next look, and coming back to Earth wakes the 3D Earth', () => withPage(async (page, button) => {
  await page.evaluate(() => localStorage.setItem('chat_scheme', 'earth'));
  await page.reload();
  // src/earth.js draws only when data-theme is "earth" and the class is "home".
  for (const [look, theme] of [['light', 'light'], ['dark', 'dark'], ['system', undefined], ['earth', 'earth']]) {
    await button.click();
    await page.getByRole('button', { name: 'Look of the page: ' + look }).waitFor();
    expect(await page.evaluate(() => { const r = document.documentElement; return { theme: r.dataset.theme, scheme: r.dataset.scheme, home: r.classList.contains('home') }; }))
      .toEqual({ theme, scheme: look, home: look === 'earth' });
  }
}), 30000);

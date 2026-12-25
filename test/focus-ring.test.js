// The keyboard focus ring must be seen in every look of the page, also when the device has the other one.
import {test, expect} from 'bun:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));

for (const [device, look, light] of [['light', 'earth', true], ['light', 'dark', true], ['dark', 'light', false], ['light', 'light', false], ['dark', 'dark', true]]) {
  test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))(`the focus ring on the answer mode is ${light ? 'light' : 'dark'} on a ${look} page and a ${device} device`, async () => {
    const browser = await chromium.launch({executablePath});
    try {
      const page = await browser.newPage({colorScheme: device});
      await page.addInitScript((v) => localStorage.setItem('chat_scheme', v), look);
      await page.route('**/*', (route) => {
        const path = new URL(route.request().url()).pathname;
        if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
        return route.fulfill({json: {}});
      });
      await page.goto('http://localhost/');
      await page.getByLabel('Message input', {exact: true}).focus();
      await page.keyboard.press('Tab');
      const ring = await page.evaluate(() => {
        const e = document.activeElement, c = getComputedStyle(e);
        return {mode: e.dataset.value, style: c.outlineStyle, color: c.outlineColor, scheme: c.colorScheme};
      });
      expect(ring.mode).toBe('fast');
      expect(ring.scheme).toBe(look === 'light' ? 'light' : 'dark');
      expect(ring.style).toBe('solid');
      expect(Number(/\d+/.exec(ring.color)[0]) > 128).toBe(light);
    } finally { await browser.close(); }
  }, 45000);
}

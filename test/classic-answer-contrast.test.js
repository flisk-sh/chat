// The selected answers on /classic must remain legible in the chosen look, regardless of OS theme.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appPage } from '../src/page.js';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const luminance = (rgb) => {
  const values = rgb.match(/\d+/g).slice(0, 3).map(Number).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * values[0] + 0.7152 * values[1] + 0.0722 * values[2];
};

test.skipIf(!existsSync(executablePath))('completed video answer has at least 4.5:1 contrast in every look and system scheme', async () => {
  const browser = await chromium.launch({ executablePath });
  const failures = [];
  try {
    for (const colorScheme of ['light', 'dark']) {
      for (const theme of ['classic', 'earth', 'ivory', 'glow', 'focus', 'voice']) {
        const context = await browser.newContext({ colorScheme, viewport: { width: 1280, height: 800 } });
        try {
          await context.route('**/*', async (route) => {
            const url = new URL(route.request().url());
            if (url.pathname === '/classic' && url.hostname === 'localhost') return route.fulfill({ contentType: 'text/html', body: appPage({ login: 'anon-test', anon: true, theme }) });
            return route.fulfill({ status: 200, body: '' });
          });
          const page = await context.newPage();
          await page.goto('http://localhost/classic');
          await page.locator('#task').fill('Make a video about coffee');
          await page.locator('#go').click();
          await page.getByRole('button', { name: 'Skip, just build it', exact: true }).click();
          const chip = page.locator('.zchip.ok').filter({ hasText: 'What: A video' });
          await expect(chip.count()).resolves.toBe(1);
          const { color, backgroundColor } = await chip.evaluate((el) => {
            const css = getComputedStyle(el);
            return { color: css.color, backgroundColor: css.backgroundColor };
          });
          const [dark, light] = [luminance(color), luminance(backgroundColor)].sort((a, b) => a - b);
          const contrast = (light + .05) / (dark + .05);
          if (contrast < 4.5) failures.push({ theme, colorScheme, contrast, color, backgroundColor });
        } finally { await context.close(); }
      }
    }
    expect(failures).toEqual([]);
  } finally { await browser.close(); }
}, 30000);

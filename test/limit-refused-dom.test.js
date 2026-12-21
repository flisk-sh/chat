// #689 in a real browser, on the built page: a guest at 10 of 10 sends a task, the limit refuses it, and the text stays on screen.
// Start free with GitHub from the limit card keeps it, and once signed in the same task is sent again with no retyping.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));
const TASK = 'What is 3+3? Just the number.';

test.skipIf(skip)('a task refused at the free limit stays visible, and runs after GitHub sign-in with no retyping', async () => {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}});
    page.setDefaultTimeout(10000);
    const runs = [];
    await page.addInitScript(() => { window.__BOOT__ = JSON.parse(sessionStorage.getItem('__test_boot') || '{"login":"guest","anon":true}'); });
    await page.route('**/*', (route) => {
      const req = route.request();
      const path = new URL(req.url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      if (path === '/api/run') { runs.push(req.postData() || ''); return route.fulfill({status: 429, json: {error: 'You used all 10 free tasks today', limit: 10, resetsIn: 3000}}); }
      // GitHub sign-in: the test stands in for it and comes back home signed in.
      if (path === '/auth/start') return route.fulfill({contentType: 'text/html', body: "<script>sessionStorage.setItem('__test_boot', JSON.stringify({login: 'octo'})); location.href = '/';</script>"});
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    const box = page.getByLabel('Message input', {exact: true});
    await box.fill(TASK);
    await box.press('Enter');
    await page.getByText('Daily limit reached').waitFor();
    // The refused text is in the DOM: back in the composer, ready to edit or send again.
    expect((await box.innerText()).trim()).toBe(TASK);
    expect(runs).toHaveLength(1);

    await page.getByRole('link', {name: 'Start free with GitHub'}).last().click();
    // Home again, signed in: the kept task is sent once, by itself.
    await page.waitForFunction(() => window.__BOOT__?.login === 'octo');
    for (let i = 0; i < 50 && runs.length < 2; i++) await page.waitForTimeout(100);
    expect(runs).toHaveLength(2);
    expect(runs[1]).toContain(TASK);
  } finally { await browser.close(); }
}, 45000);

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

test.skipIf(skip)('on a phone the limit card fits, its links are 44px high, and a task of several lines survives GitHub sign-in and a failed OpenRouter login', async () => {
  const LINES = 'Write a list:\napples\npears';
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}, hasTouch: true, isMobile: true});
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => { window.__BOOT__ = {login: 'guest', anon: true}; });
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.pathname === '/auth/start') return route.fulfill({contentType: 'text/html', body: 'GitHub'});
      if (url.hostname === 'openrouter.ai') return url.pathname === '/auth' ? route.fulfill({contentType: 'text/html', body: 'OpenRouter'}) : route.fulfill({status: 400, headers: {'access-control-allow-origin': '*'}, json: {error: {message: 'bad code'}}});
      if (['/', '/app.js', '/app.css'].includes(url.pathname)) return route.fulfill({path: asset(url.pathname === '/' ? 'index.html' : url.pathname.slice(1))});
      if (url.pathname === '/api/run') return route.fulfill({status: 429, json: {error: 'You used all 10 free tasks today', limit: 10, resetsIn: 3000}});
      return route.fulfill({json: {}});
    });
    const box = page.getByLabel('Message input', {exact: true});
    const refuse = async () => {
      await box.click();
      for (const [i, line] of LINES.split('\n').entries()) { if (i) await page.keyboard.press('Shift+Enter'); await page.keyboard.type(line); }
      await page.getByRole('button', {name: /^Send/}).first().click();
      await page.getByText('Daily limit reached').waitFor();
    };
    await page.goto('http://localhost/');
    await refuse();
    const card = page.getByRole('alert').filter({hasText: 'Daily limit reached'});
    for (const link of await card.getByRole('link').all()) expect((await link.boundingBox()).height).toBeGreaterThanOrEqual(44);
    // The page's dark shadow made the words on the white GitHub button smudgy.
    expect(await card.getByRole('link').first().evaluate((el) => getComputedStyle(el).textShadow)).toBe('none');
    // A long label, as in German, breaks into two lines and stays inside a 320px screen.
    await page.setViewportSize({width: 320, height: 844});
    await card.getByText('Connect your AI').first().evaluate((el) => { el.textContent = 'Meine eigene künstliche Intelligenz verbinden'; });
    const wide = await card.boundingBox();
    expect(wide.x + wide.width).toBeLessThanOrEqual(320);
    await page.setViewportSize({width: 390, height: 844});
    await card.getByRole('link', {name: 'Start free with GitHub'}).click();
    await page.waitForURL('**/auth/start**');
    expect(await page.evaluate(() => sessionStorage.getItem('chat_pending'))).toBe(LINES);

    await page.evaluate(() => sessionStorage.clear());
    await page.goto('http://localhost/');
    await refuse();
    await card.getByRole('button', {name: 'Sign in with OpenRouter, free'}).click();
    await page.waitForURL('https://openrouter.ai/auth**');
    await page.goto('http://localhost/?code=x');
    await page.getByText('OpenRouter login failed').first().waitFor();
    expect((await box.innerText()).trim()).toBe(LINES);
  } finally { await browser.close(); }
}, 45000);

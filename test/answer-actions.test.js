// The buttons under an answer, and Try again on a failed one.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { quoteText } from '../web/src/chat-store.js';

globalThis.requestAnimationFrame ??= () => 0;
const { answerItems } = await import('../web/src/AnswerActions.jsx');
const copyOf = (text) => { let got; answerItems({ text, copy: (_, body) => { got = body; }, save() {} }).items[0].onClick(); return got; };

test('Copy keeps code and signs as they are, and takes only the Markdown marks away', () => {
  const code = '# sum\ndef add_all(a_list, *args):\n    return a_list[0] ** 2 if len(a_list) > 1 else 0';
  expect(copyOf('```python\n' + code + '\n```')).toBe(code);
  expect(copyOf('## Use `max_tokens` in C#')).toBe('Use max_tokens in C#');
  expect(copyOf('| top_p | 2 * 3 | 5 > 4 |')).toBe('| top_p | 2 * 3 | 5 > 4 |');
  expect(copyOf('> **bold _and_ `a_b`** *soft* __strong__ [docs](https://a.b/c_d)')).toBe('bold and a_b soft strong docs');
  expect(copyOf('- **first**\n- second\n\n1. one')).toBe('- first\n- second\n\n1. one');
});

test('Quote keeps names and signs too', () => {
  expect(quoteText('**Set** `max_tokens` to 2 * 3 in C#')).toBe('> Set max_tokens to 2 * 3 in C#\n\n');
});

test('a long run of marks does not hold up the page', () => {
  const at = performance.now();
  for (const s of ['*a ', '_a ', '`', '**', '__', '[', '> ', '*a' + ' '.repeat(50)]) copyOf(s.repeat(20000));
  expect(performance.now() - at).toBeLessThan(3000);
});

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

test.skipIf(skip)('on a phone a tap on the icon of a menu row works, and the label is level with its icon', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    let runs = 0;
    await page.addInitScript(() => { window.__BOOT__ = { login: 'guest', anon: true }; });
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      if (path !== '/api/run') return route.fulfill({ json: {} });
      runs++;
      return route.fulfill({ contentType: 'application/x-ndjson', body: '{"type":"delta","text":"Hello there"}\n{"type":"done","ms":1}\n' });
    });
    await page.goto('http://localhost/');
    const box = page.getByLabel('Message input', { exact: true });
    await box.fill('hi');
    await page.getByRole('button', { name: /^Send/ }).last().tap();
    await page.getByRole('button', { name: 'More actions for this answer' }).tap();
    const row = page.locator('dialog[open] li').filter({ hasText: 'Try again' });
    await row.waitFor();
    await page.waitForTimeout(600); // the sheet slides in
    const icon = await row.locator('svg').first().boundingBox(), label = await row.getByText('Try again', { exact: true }).boundingBox();
    expect(Math.abs(icon.y + icon.height / 2 - label.y - label.height / 2)).toBeLessThan(3);
    await page.touchscreen.tap(icon.x + icon.width / 2, icon.y + icon.height / 2);
    for (let i = 0; i < 50 && runs < 2; i++) await page.waitForTimeout(100);
    expect(runs).toBe(2);
  } finally { await browser.close(); }
}, 45000);

test.skipIf(skip)('Try again on an older failed answer sends that question again, not the newest', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(10000);
    const runs = [];
    await page.addInitScript(() => { window.__BOOT__ = { login: 'guest', anon: true }; });
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      if (path !== '/api/run') return route.fulfill({ json: {} });
      const { task } = route.request().postDataJSON();
      const events = runs.push(task) === 1 ? [{ type: 'error', error: 'The AI is busy.', kind: 'busy' }] : [{ type: 'delta', text: 'Answer to ' + task }];
      return route.fulfill({ contentType: 'application/x-ndjson', body: [...events, { type: 'done', ms: 1 }].map((e) => JSON.stringify(e) + '\n').join('') });
    });
    await page.goto('http://localhost/');
    const box = page.getByLabel('Message input', { exact: true });
    await box.fill('first question');
    await box.press('Enter');
    await page.getByRole('alert').getByRole('button', { name: 'Try again' }).waitFor();
    await box.fill('second question');
    await box.press('Enter');
    await page.getByText('Answer to second question', { exact: true }).waitFor();
    await page.getByRole('alert').getByRole('button', { name: 'Try again' }).click();
    for (let i = 0; i < 50 && runs.length < 3; i++) await page.waitForTimeout(100);
    expect(runs).toEqual(['first question', 'second question', 'first question']);
    await page.getByText('Answer to first question', { exact: true }).waitFor();
  } finally { await browser.close(); }
}, 45000);

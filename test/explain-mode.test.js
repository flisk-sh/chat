// Explain mode in a real browser: a press explains and does nothing else, and a phone can leave the mode again.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

async function inExplainMode(run) {
  const browser = await chromium.launch({ executablePath, args: ['--disable-features=MacAppCodeSignClone'] });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.setDefaultTimeout(5000);
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({ path: asset(path === '/' ? 'index.html' : path.slice(1)) });
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', { exact: true }).waitFor();
    const more = page.getByRole('button', { name: 'More: explain, look, AI model' });
    await more.tap();
    await page.getByText('Explain', { exact: true }).tap();
    await page.getByText('Explain mode: tap any dashed control').waitFor();
    await page.getByText('Leave explain mode').waitFor({ state: 'hidden' });
    await run({ page, more, card: (name) => page.getByRole('dialog', { name, exact: true }) });
  } finally { await browser.close(); }
}

test.skipIf(skip)('a phone can leave Explain mode: its line does not cover the top bar', () => inExplainMode(async ({ page, more }) => {
  await more.tap();
  await page.getByText('Leave explain mode').tap();
  await page.locator('.explain-note').waitFor({ state: 'detached' });
}), 30000);

test.skipIf(skip)('the tap that closes a card does not press the control under it', () => inExplainMode(async ({ page, card }) => {
  const under = await page.getByRole('radio').nth(2).boundingBox();
  await page.getByRole('button', { name: 'More: model, computers, voice, attach' }).tap();
  await card('The + menu').waitFor();
  await page.touchscreen.tap(under.x + under.width / 2, under.y + under.height / 2);
  await card('The + menu').waitFor({ state: 'detached' });
  await page.waitForTimeout(300);
  expect(await page.locator('.peek-card').count()).toBe(0);
  expect(await page.getByRole('radio').nth(0).getAttribute('aria-checked')).toBe('true');
}), 30000);

test.skipIf(skip)('a way to answer is explained and not picked, by finger and by keyboard', () => inExplainMode(async ({ page, card }) => {
  const ways = page.getByRole('radio');
  await ways.nth(1).tap();
  await card('Ask me first').waitFor();
  await page.keyboard.press('Escape');
  await card('Ask me first').waitFor({ state: 'detached' });
  await ways.nth(0).focus();
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(200);
  expect(await ways.nth(0).getAttribute('aria-checked')).toBe('true');
}), 30000);

test.skipIf(skip)('in the chat drawer the card lies over the drawer, and closing it keeps the drawer', () => inExplainMode(async ({ page, card }) => {
  await page.getByRole('button', { name: 'Open navigation' }).tap();
  const drawer = page.locator('dialog[open]');
  const newChat = drawer.getByRole('button', { name: 'New chat' });
  for (const close of [() => page.touchscreen.tap(200, 780), () => page.keyboard.press('Escape')]) {
    await newChat.tap();
    await card('New chat').waitFor();
    expect(await page.locator('.peek-card').evaluate((c) => { const r = c.getBoundingClientRect(); return c.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)); })).toBe(true);
    await close();
    await page.locator('.peek-card').waitFor({ state: 'detached' });
    await page.waitForTimeout(300);
    expect(await newChat.isVisible()).toBe(true);
  }
}), 30000);

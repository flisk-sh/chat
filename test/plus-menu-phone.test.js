import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const usage = [['pictures', 6], ['tasks', 10], ['talk', 30], ['computer', 10]].map(([key, limit]) => ({ key, limit, used: 0 }));
const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();

// The + menu opens inside the composer, so the fixed 44px height of the composer's own buttons once squashed its tiles and rows:
// the text of one tile was drawn over the next, and the rows lost their names.
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'on a phone or a tablet nothing in the + menu is drawn outside its own button, in short and long languages',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const [lang, width] of [['uk', 393], ['de', 320], ['en', 393], ['uk', 1024]]) {
        const context = await browser.newContext({ viewport: { width, height: 852 }, hasTouch: true, isMobile: true });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang: lang === 'en' ? undefined : lang }) });
            if (url.pathname === '/settings/data') return route.fulfill({ json: { usage } });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        await page.locator('.astryx-chat-composer button').first().tap();
        const menu = page.locator('dialog[open],[popover]:popover-open').filter({ has: page.getByRole('progressbar') });
        await menu.getByRole('progressbar').nth(3).waitFor();
        const found = await menu.evaluate((el) => {
          const buttons = [...el.querySelectorAll('button')];
          // The first text line of a squashed row had 4px of its 24px, so a child shorter than its own text counts too.
          const bad = buttons.filter((b) => b.scrollHeight > b.clientHeight + 1 || [...b.children].some((c) => c.clientHeight > 1 && c.scrollHeight > c.clientHeight + 1));
          return { count: buttons.length, bad: bad.map((b) => b.textContent), keycaps: [...el.querySelectorAll('.astryx-kbd')].filter((k) => k.getClientRects().length).length, text: el.textContent };
        });
        expect(found.count, lang).toBeGreaterThan(10);
        expect(found.bad, lang).toEqual([]);
        if (width < 600) expect(found.keycaps, lang).toBe(0);
        if (lang === 'uk') {
          expect(found.text).toContain('ще 6');
          expect(found.text).toMatch(/плагінів \d+, готових до роботи \d+/);
          expect(found.text).not.toMatch(/ left|plugins/);
        }
        await context.close();
      }
    } finally { await browser.close(); }
  },
  90000,
);

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'the lab report is the fourth example for a guest and for a signed-in person, and fills the box in the page language',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const anon of [true, false]) {
        const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: anon ? 'anon-0123456789abcdef' : 'ada', anon, lang: 'uk' }) });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        const chips = page.locator('.start .chips button');
        await chips.first().waitFor();
        expect(await chips.count()).toBe(anon ? 4 : 7);
        expect(await chips.nth(3).innerText()).toBe('Лабораторна робота');
        await chips.nth(3).click();
        await page.locator('.astryx-chat-composer-input').getByText('Зроби лабораторну роботу: визнач g за допомогою маятника').waitFor({ timeout: 5000 });
        await context.close();
      }
    } finally { await browser.close(); }
  },
  60000,
);

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'Create image in the + menu is named in the page language, and what is typed next goes after its sentence',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      for (const [lang, name] of [['en', 'Create image: 6 of 6 pictures left'], ['de', 'Bild erstellen: noch 6 von 6 Bildern']]) {
        const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
        const page = await context.newPage();
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang: lang === 'en' ? undefined : lang }) });
            if (url.pathname === '/settings/data') return route.fulfill({ json: { usage } });
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
          }
          return route.fulfill({ json: {} });
        });
        await page.goto('http://localhost/');
        await page.locator('.astryx-chat-composer button').first().click();
        const tile = page.locator('button').filter({ has: page.getByRole('progressbar') }).first();
        await tile.waitFor();
        expect(await tile.getAttribute('aria-label')).toBe(name);
        await tile.click();
        const box = page.locator('.astryx-chat-composer-input [contenteditable]');
        await box.getByText('Draw a picture of').waitFor();
        await page.waitForTimeout(300);
        await page.keyboard.type('a red fox');
        expect((await box.innerText()).replace(/\s+/g, ' ').trim(), lang).toBe('Draw a picture of a red fox');
        await context.close();
      }
    } finally { await browser.close(); }
  },
  60000,
);

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'a press right after + on a phone (a double tap) runs nothing in the menu, and a later press does',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
      const page = await context.newPage();
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
          if (url.pathname === '/settings/data') return route.fulfill({ json: { usage } });
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      // Both presses happen in the page at one spot, so a slow machine cannot stretch the time between them. detail 1 is a finger or a mouse.
      await page.locator('.astryx-chat-composer button').first().waitFor();
      await page.evaluate(async () => {
        const press = (el) => el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
        press(document.querySelector('.astryx-chat-composer button'));
        const website = () => [...document.querySelectorAll('dialog[open] button')].find((b) => b.textContent.trim() === 'Website');
        while (!website()) await new Promise((r) => setTimeout(r, 5));
        press(website());
      });
      await page.waitForTimeout(600);
      const box = page.locator('.astryx-chat-composer-input [contenteditable]');
      expect((await box.innerText()).trim()).toBe('');
      const website = page.locator('dialog[open]').getByRole('button', { name: 'Website', exact: true });
      expect(await website.count()).toBe(1);
      await website.tap();
      await box.getByText('Make me a website about').waitFor({ timeout: 5000 });
      await context.close();
    } finally { await browser.close(); }
  },
  60000,
);

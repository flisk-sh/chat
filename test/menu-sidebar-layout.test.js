// The Commands menu uses the box width, and the closed sidebar shows nothing cut off. Real layout in a real browser, on the built page.
import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { AR } from '../src/i18n-ar.js';
import { DA } from '../src/i18n-da.js';
import { DE } from '../src/i18n-de.js';
import { ES } from '../src/i18n-es.js';
import { FR } from '../src/i18n-fr.js';
import { HI } from '../src/i18n-hi.js';
import { JA } from '../src/i18n-ja.js';
import { NL } from '../src/i18n-nl.js';
import { TR } from '../src/i18n-tr.js';
import { UK } from '../src/i18n-uk.js';
import { ZH } from '../src/i18n-zh.js';
import { UK as UK_HOME } from '../src/i18n.js';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));
const skip = !existsSync(executablePath) || !existsSync(asset('app.js'));

async function withPage(viewport, run) {
  const browser = await chromium.launch({executablePath});
  try {
    const page = await browser.newPage({viewport});
    page.setDefaultTimeout(10000);
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    await page.getByLabel('Message input', {exact: true}).waitFor();
    await run(page);
  } finally { await browser.close(); }
}

for (const viewport of [{width: 1440, height: 900}, {width: 375, height: 812}]) {
  test.skipIf(skip)(`the Commands menu fills the box and stays short at ${viewport.width}px`, () => withPage(viewport, async (page) => {
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByRole('combobox', {name: 'Command menu'}).waitFor();
    const box = await page.locator('.astryx-chat-composer-drawer').boundingBox();
    for (const part of ['.cmdk-input', '.cmdk-list']) {
      const inner = await page.locator(part).boundingBox();
      expect(inner.width).toBeGreaterThan(box.width - 40);
      expect(inner.x - box.x).toBeLessThan(20);
    }
    expect((await page.locator('.cmdk-list').boundingBox()).height).toBeLessThanOrEqual(240);
    expect(box.height).toBeLessThanOrEqual(340);
  }), 45000);
}

test.skipIf(skip)('the closed sidebar shows nothing cut off, and search opens it again', () => withPage({width: 1440, height: 900}, async (page) => {
  const nav = page.locator('nav.astryx-side-nav');
  await page.getByRole('button', {name: 'Collapse sidebar'}).click();
  await page.waitForFunction(() => document.querySelector('nav.astryx-side-nav').getBoundingClientRect().width < 60);
  // Every visible word and control is inside the strip.
  const outside = await nav.evaluate((el) => {
    const edge = el.getBoundingClientRect();
    return [...el.querySelectorAll('*')].filter((n) => {
      const words = [...n.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
      if (!words && !n.matches('button, a, img, input')) return false;
      const r = n.getBoundingClientRect();
      if (r.width <= 1 || r.height <= 1 || !n.checkVisibility()) return false;
      return r.left < edge.left - 0.5 || r.right > edge.right + 0.5;
    }).map((n) => n.textContent || n.tagName);
  });
  expect(outside).toEqual([]);
  expect(await nav.getByRole('button', {name: 'New chat'}).isVisible()).toBe(true);
  await nav.getByRole('button', {name: 'Search your chats'}).click();
  await page.waitForFunction(() => document.activeElement?.closest('.chat-search'));
  expect(await nav.getByText('Flisk Chat').isVisible()).toBe(true);
}), 45000);

test.skipIf(skip)('the German search button fits the sidebar', () => withPage({width: 1440, height: 900}, async (page) => {
  const cut = await page.getByRole('button', {name: 'Search your chats'}).evaluate((button, german) => {
    const walk = document.createTreeWalker(button, NodeFilter.SHOW_TEXT);
    let node; while ((node = walk.nextNode()) && node.textContent !== 'Search your chats');
    node.textContent = german;
    return [button, ...button.querySelectorAll('*')].filter((n) => n.clientWidth > 1 && n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent);
  }, DE['Search your chats']);
  expect(cut).toEqual([]);
}), 45000);

test.skipIf(skip)('the phone drawer does not open by itself after the phone is turned and turned back', () => withPage({width: 390, height: 844}, async (page) => {
  const drawer = page.locator('dialog[open] .astryx-mobile-nav-drawer');
  await page.getByRole('button', {name: 'Open navigation'}).click();
  await drawer.waitFor();
  await page.setViewportSize({width: 844, height: 390});
  await page.getByRole('button', {name: 'Collapse sidebar'}).waitFor();
  await page.setViewportSize({width: 390, height: 844});
  await page.getByRole('button', {name: 'Open navigation'}).waitFor();
  await page.waitForTimeout(700);
  expect(await drawer.count()).toBe(0);
  await page.getByRole('button', {name: 'Open navigation'}).click();
  await drawer.waitFor();
}), 45000);

test('the sidebar and drawer buttons have a name in every language', () => {
  for (const [code, dict] of Object.entries({'uk at /': UK_HOME, AR, DA, DE, ES, FR, HI, JA, NL, TR, UK, ZH})) {
    for (const name of ['Collapse sidebar', 'Expand sidebar', 'Open navigation', 'Close navigation']) expect(dict[name], `${code}: ${name}`).toBeString();
  }
});

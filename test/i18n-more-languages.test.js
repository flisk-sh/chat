import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { DE } from '../src/i18n-de.js';
import { UK, UK_PATTERNS, ukScript } from '../src/i18n-uk.js';
import { NL, NL_PATTERNS, nlScript } from '../src/i18n-nl.js';
import { AR, AR_PATTERNS, arScript } from '../src/i18n-ar.js';
import { FR, FR_PATTERNS, frScript } from '../src/i18n-fr.js';
import { ES, ES_PATTERNS, esScript } from '../src/i18n-es.js';
import { DA, DA_PATTERNS, daScript } from '../src/i18n-da.js';
import { TR, TR_PATTERNS, trScript } from '../src/i18n-tr.js';
import { wantsAsian } from '../src/i18n-script.js';
import { appAsset, chatPage } from '../src/app-page.js';
import worker from '../src/index.js';

const LANGS = [
  ['uk', UK, UK_PATTERNS, ukScript],
  ['nl', NL, NL_PATTERNS, nlScript],
  ['ar', AR, AR_PATTERNS, arScript],
  ['fr', FR, FR_PATTERNS, frScript],
  ['es', ES, ES_PATTERNS, esScript],
  ['da', DA, DA_PATTERNS, daScript],
  ['tr', TR, TR_PATTERNS, trScript],
];

for (const [code, dict, patterns, script] of LANGS) {
  test(`${code}: every German key has a filled-in translation, the same key count, and patterns`, () => {
    expect(Object.keys(dict).length).toBe(Object.keys(DE).length);
    for (const k of Object.keys(DE)) {
      expect(dict[k], `${code} key: ${k}`).toBeString();
      expect(dict[k].trim().length, `${code} empty: ${k}`).toBeGreaterThan(0);
    }
    expect(patterns.length).toBeGreaterThan(5);
  });

  test(`${code}: the script is valid JavaScript and ships no raw </script>`, () => {
    expect(() => new Function(script())).not.toThrow();
    expect(script()).not.toContain('</script');
  });

  test(`${code}: /${code}/ is served in its language with its own canonical link`, async () => {
    const html = chatPage({ login: 'ada', lang: code });
    expect(html).toContain(`<html lang="${code}"`);
    expect(html).toContain(`<link rel="canonical" href="https://chat.flisk.si/${code}/">`);
    const res = await worker.fetch(new Request(`https://chat.flisk.si/${code}/`), {}, { waitUntil() {} });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain(`<html lang="${code}"`);
  });
}

test('Arabic is right to left on its page and in no other language', () => {
  expect(chatPage({ login: 'ada', lang: 'ar' })).toContain('<html lang="ar" dir="rtl">');
  expect(chatPage({ login: 'ada', lang: 'fr' })).not.toContain('dir="rtl"');
});

test('the sitemap lists all new languages with the full hreflang set', async () => {
  const xml = await (await worker.fetch(new Request('https://chat.flisk.si/sitemap.xml'), {}, { waitUntil() {} })).text();
  for (const c of ['uk', 'nl', 'ar', 'fr', 'es', 'da', 'tr']) {
    expect(xml).toContain(`<loc>https://chat.flisk.si/${c}/</loc>`);
    expect(xml).toContain(`hreflang="${c}" href="https://chat.flisk.si/${c}/"`);
  }
});

test('robots.txt allows the new language pages', async () => {
  const txt = await (await worker.fetch(new Request('https://chat.flisk.si/robots.txt'), {}, { waitUntil() {} })).text();
  for (const c of ['uk', 'nl', 'ar', 'fr', 'es', 'da', 'tr']) expect(txt).toContain(`Allow: /${c}/$`);
});

test('a visit from Egypt or Türkiye, or an Arabic or Turkish browser, gets that language at /', () => {
  expect(wantsAsian('EG', '')).toBe('ar');
  expect(wantsAsian('TR', '')).toBe('tr');
  expect(wantsAsian('', 'ar-EG,ar;q=0.9')).toBe('ar');
  expect(wantsAsian('', 'tr-TR,tr;q=0.9,en;q=0.8')).toBe('tr');
  // The browser language still comes first: an English browser in Egypt keeps English.
  expect(wantsAsian('EG', 'en-US,en;q=0.9')).toBe('');
  expect(wantsAsian('TR', 'en-GB')).toBe('');
  const eg = chatPage({ login: 'ada', geo: 'EG' });
  expect(eg).toContain('<html lang="en">');
  expect(eg).toContain('L="ar",F=false');
  expect(eg).toContain("if(on&&L==='ar')document.documentElement.dir='rtl'");
  expect(chatPage({ login: 'ada', geo: 'TR' })).toContain('L="tr",F=false');
});

test('tr: the page-drawing progress lines are translated, not left in English', () => {
  for (const k of ['Drawing a landing page', 'Drawing a portfolio page', 'Drawing a menu page', 'Drawing an event page', 'Drawing a pricing page', 'Drawing a page']) {
    expect(TR[k], k).toBeString();
    expect(TR[k]).not.toBe(k);
  }
});


const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'Arabic language link leaves the sidebar collapse button clickable at desktop and mobile widths',
  async () => {
    const browser = await chromium.launch({ executablePath });
    try {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/ar/') {
            return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang: 'ar', theme: 'ivory' }) });
          }
          const asset = appAsset(url.pathname);
          if (asset) {
            return route.fulfill({
              contentType: asset.headers.get('content-type'),
              body: Buffer.from(await asset.arrayBuffer()),
            });
          }
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/ar/');
      const sidebarButton = page.locator('button[aria-label="طي الشريط الجانبي"],button[aria-label="Collapse sidebar"]');
      await sidebarButton.first().waitFor();
      for (const width of [1280, 768, 375]) {
        await page.setViewportSize({ width, height: 800 });
        const layout = await page.locator('#langsw').evaluate((link) => {
          const box = link.getBoundingClientRect();
          const button = document.querySelector('button[aria-label="طي الشريط الجانبي"],button[aria-label="Collapse sidebar"]');
          const rect = button?.getBoundingClientRect();
          const visible = rect && rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < innerWidth;
          return {
            height: box.height,
            linkClickable: link.contains(document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)),
            sidebarHits: visible ? [0.25, 0.5, 0.75, 0.9].map((part) =>
              button.contains(document.elementFromPoint(rect.x + part * rect.width, rect.y + part * rect.height))) : null,
          };
        });
        if (width === 1280 || layout.sidebarHits) expect(layout.sidebarHits).toEqual([true, true, true, true]);
        expect(layout.linkClickable).toBe(true);
        expect(layout.height).toBeGreaterThanOrEqual(24);
      }
    } finally { await browser.close(); }
  },
  90000,
);

const shortcutBrowser = process.env.CHROMIUM_PATH || chromium.executablePath();
for (const [lang, platform, chord, left, right] of [
  ['ja', 'MacIntel', 'コマンド + シフト + O', '左矢印', '右矢印'],
  ['ja', 'Win32', 'コントロール + シフト + O', '左矢印', '右矢印'],
  ['zh', 'Linux x86_64', '控制键 + Shift 键 + O', '左箭头', '右箭头'],
  ['hi', 'Win32', 'कंट्रोल + शिफ़्ट + O', 'बायाँ तीर', 'दायाँ तीर'],
]) {
  test.skipIf(!existsSync(shortcutBrowser) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
    `shortcut labels follow the ${lang} locale and ${platform} platform`,
    async () => {
      const browser = await chromium.launch({executablePath: shortcutBrowser});
      try {
        const page = await browser.newPage({viewport: {width: 1280, height: 800}});
        await page.addInitScript((platform) => {
          Object.defineProperty(navigator, 'platform', {get: () => platform});
          Object.defineProperty(navigator, 'userAgentData', {
            get: () => ({platform: platform === 'MacIntel' ? 'macOS' : platform === 'Win32' ? 'Windows' : 'Linux'}),
          });
        }, platform);
        await page.route('**/*', async (route) => {
          const url = new URL(route.request().url());
          if (url.hostname === 'localhost') {
            if (url.pathname === '/' + lang + '/') {
              return route.fulfill({contentType: 'text/html', body: chatPage({login: 'tester', lang, theme: 'ivory'})});
            }
            const asset = appAsset(url.pathname);
            if (asset) return route.fulfill({
              contentType: asset.headers.get('content-type'),
              body: Buffer.from(await asset.arrayBuffer()),
            });
          }
          return route.fulfill({json: {}});
        });
        await page.goto('http://localhost/' + lang + '/');
        const shortcut = page.locator('.astryx-kbd').filter({hasText: /O$/}).first();
        await shortcut.waitFor();
        expect(await shortcut.getAttribute('aria-label')).toBe(chord);
        expect((await shortcut.textContent()).startsWith(platform === 'MacIntel' ? '⌘' : 'Ctrl')).toBe(true);
        await page.evaluate(() => {
          for (const [id, label] of [['left-kbd', 'Left arrow'], ['right-kbd', 'Right arrow'], ['ordinary-label', 'Control + O']]) {
            const element = document.createElement('span');
            if (id !== 'ordinary-label') element.className = 'astryx-kbd';
            element.id = id;
            element.setAttribute('aria-label', label);
            document.body.append(element);
          }
        });
        expect(await page.locator('#left-kbd').getAttribute('aria-label')).toBe(left);
        expect(await page.locator('#right-kbd').getAttribute('aria-label')).toBe(right);
        expect(await page.locator('#ordinary-label').getAttribute('aria-label')).toBe('Control + O');
      } finally { await browser.close(); }
    },
    60000,
  );
}

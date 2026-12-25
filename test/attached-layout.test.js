import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const usage = [['pictures', 6], ['tasks', 10], ['talk', 30], ['computer', 10]].map(([key, limit]) => ({ key, limit, used: 0 }));
const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const file = (name) => ({ name, mimeType: 'text/plain', buffer: Buffer.from('hello') });

test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)))(
  'files leave the answer choices on one line, tile names break between words, and a notice can be pressed and leaves in time',
  async () => {
    const browser = await chromium.launch({ executablePath });
    const open = async (lang, width, mobile, onRun) => {
      const page = await (await browser.newContext({ viewport: { width, height: 844 }, hasTouch: mobile, isMobile: mobile })).newPage();
      await page.route('**/*', async (route) => {
        const url = new URL(route.request().url());
        if (url.hostname === 'localhost') {
          if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang }) });
          if (url.pathname === '/settings/data') return route.fulfill({ json: { usage } });
          if (url.pathname === '/api/run' && onRun) return onRun(route);
          const asset = appAsset(url.pathname);
          if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
        }
        return route.fulfill({ json: {} });
      });
      await page.goto('http://localhost/');
      await page.locator('.one-row [contenteditable=true]').first().waitFor();
      return page;
    };
    try {
      for (const [lang, width] of [['en', 390], ['de', 320], ['en', 1280]]) {
        const page = await open(lang, width, width < 600);
        for (const name of ['quarterly-report-notes.txt', 'meeting-minutes-december.txt']) await page.locator('input[type=file]').first().setInputFiles(file(name));
        await page.locator('.file-chip').nth(1).waitFor();
        const tops = await page.locator('.one-row .astryx-segmented-control-item').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
        expect(tops.length).toBe(3);
        expect(new Set(tops).size, `${lang} ${width}`).toBe(1);
        if (width < 600) {
          await page.locator('input[type=file]').first().setInputFiles(Array.from({ length: 11 }, (_, i) => file(`f${i}.txt`)));
          expect((await page.locator('.notice button').boundingBox()).height).toBeGreaterThanOrEqual(44);
        }
        await page.context().close();
      }

      const german = await open('de', 320, true);
      await german.locator('.astryx-chat-composer button').first().tap();
      await german.getByRole('progressbar').nth(3).waitFor();
      const broken = await german.locator('button:has([role=progressbar])').evaluateAll((tiles) => tiles.flatMap((tile) => {
        const out = [], walk = document.createTreeWalker(tile, NodeFilter.SHOW_TEXT);
        for (let n = walk.nextNode(); n; n = walk.nextNode()) for (const m of n.data.matchAll(/\S+/g)) {
          const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length);
          // A line may end after the hyphen of "Computer-Aufgaben", nowhere else inside a word.
          if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1 + (m[0].match(/-(?=.)/g) || []).length) out.push(m[0]);
        }
        return out;
      }));
      expect(broken).toEqual([]);
      await german.context().close();

      let answer;
      const page = await open('en', 1280, false, (route) => { answer = () => route.fulfill({ contentType: 'application/x-ndjson', body: '{"type":"answer","text":"Hello there."}\n{"type":"done","ms":5}\n' }); });
      const box = page.locator('.one-row [contenteditable=true]').first();
      const notice = page.locator('.notice');
      await box.click(); await page.keyboard.type('hi'); await page.keyboard.press('Enter');
      await page.getByRole('button', { name: 'Stop' }).first().waitFor();
      await page.keyboard.type('next'); await page.keyboard.press('Enter');
      await notice.waitFor();
      for (let i = 0; i < 20 && await notice.count(); i++) { await page.keyboard.type('a'); await page.waitForTimeout(500); }
      expect(await notice.count(), 'typing must not keep the notice open').toBe(0);
      await page.keyboard.press('Enter'); await notice.waitFor();
      answer();
      await notice.waitFor({ state: 'detached', timeout: 3000 });
    } finally { await browser.close(); }
  },
  90000,
);

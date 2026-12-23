// Homework from photos in the real page (docs/adr/0007 to 0009): big photos are made smaller, one press sends them, the next question
// has them again, and a line that breaks off ends in an error with Try again.
import {expect, test} from 'bun:test';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {PHOTO_BUDGET, PHOTO_KEEP, PHOTO_MAX_BYTES, photoShare} from '../web/src/shrink-photo.js';

const executablePath = process.env.CHROMIUM_PATH || chromium.executablePath();
const asset = (name) => fileURLToPath(new URL('../web/dist/' + name, import.meta.url));

test('one photo may be big, ten together stay in the budget, however they are picked', () => {
  expect(photoShare({used: 0, picking: 1, free: 9})).toBe(750_000);
  expect(photoShare({used: 0, picking: 1, free: 0})).toBe(PHOTO_MAX_BYTES);
  expect(photoShare({used: 0, picking: 10, free: 0})).toBe(PHOTO_BUDGET / 10);
  let used = 0;
  for (let i = 0; i < 10; i++) used += photoShare({used, picking: 1, free: 9 - i});
  expect(used).toBeLessThanOrEqual(PHOTO_BUDGET);
  expect(photoShare({used: 9e9, picking: 1, free: 0})).toBe(PHOTO_KEEP);
});

test.skipIf(!existsSync(executablePath) || !existsSync(asset('app.js')))('six phone photos: attach, press, ask again, drop them, and a broken line', async () => {
  const browser = await chromium.launch({executablePath, args: ['--disable-features=MacAppCodeSignClone']});
  try {
    const page = await browser.newPage({viewport: {width: 390, height: 844}});
    page.setDefaultTimeout(8000);
    const sent = [];
    let reply = '{"type":"answer","text":"**Task 1.** v = s / t"}\n{"type":"done"}\n';
    await page.route('**/*', (route) => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/run') { sent.push(route.request().postDataJSON()); return route.fulfill({contentType: 'application/x-ndjson', body: reply}); }
      if (['/', '/app.js', '/app.css'].includes(path)) return route.fulfill({path: asset(path === '/' ? 'index.html' : path.slice(1))});
      return route.fulfill({json: {}});
    });
    await page.goto('http://localhost/');
    // Noise does not compress, so this is as heavy as a phone photo of a page.
    const b64 = await page.evaluate(async () => {
      const c = document.createElement('canvas'); c.width = 2400; c.height = 3200;
      const g = c.getContext('2d'), d = g.createImageData(2400, 3200);
      for (let i = 0; i < d.data.length; i += 4) { const v = 150 + Math.random() * 90; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
      g.putImageData(d, 0, 0);
      const b = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.9));
      return await new Promise((r) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.readAsDataURL(b); });
    });
    const buffer = Buffer.from(b64, 'base64');
    expect(buffer.length).toBeGreaterThan(2_000_000);
    const button = (name) => page.getByRole('button', {name, exact: true});
    expect(await button('Solve it for me').count()).toBe(0);
    await page.locator('input[type=file][multiple]').first().setInputFiles(Array.from({length: 6}, (_, i) => ({name: `page${i + 1}.jpg`, mimeType: 'image/jpeg', buffer})));
    await button('Solve it for me').waitFor();
    // The three choices fit on a phone.
    for (const name of ['Solve it for me', 'Show two ways', 'Solve it with me']) {
      const box = await button(name).boundingBox();
      expect(box.x >= 0 && box.x + box.width <= 390).toBe(true);
    }
    if (process.env.HOMEWORK_SHOT) await page.screenshot({path: process.env.HOMEWORK_SHOT + '-1.png'});
    // The attached pages do not push the answer modes out of their row.
    const modes = await page.getByLabel('How to answer', {exact: true}).first().boundingBox();
    expect(modes.height).toBeLessThan(60);
    await button('Solve it for me').click();
    await page.getByText('v = s / t').first().waitFor();
    expect(sent[0].homework).toEqual({way: 'solve', again: false});
    expect(sent[0].task).toBe('Solve it for me');
    expect(sent[0].files.map((f) => f.name)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `page${n}.jpg`));
    expect(sent[0].files.reduce((n, f) => n + f.content.length * 0.75, 0)).toBeLessThan(PHOTO_BUDGET * 1.1);

    // The next question has the photos again, and the page says so.
    const kept = page.getByText('Photos kept for your next question');
    await kept.waitFor();
    if (process.env.HOMEWORK_SHOT) await page.screenshot({path: process.env.HOMEWORK_SHOT + '-2.png'});
    const box = page.getByLabel('Message input', {exact: true});
    reply = '{"type":"thinking","step":1,"of":1}\n{"type":"delta","text":"half of"}\n';
    await box.fill('fill table 1');
    await box.press('Enter');
    // The line broke off: the words stay, an error is shown, and Try again sends the same photos.
    await page.getByText('The answer stopped before it was finished').first().waitFor();
    expect(await page.getByText('half of').first().isVisible()).toBe(true);
    expect([sent[1].task, sent[1].homework, sent[1].files.length]).toEqual(['fill table 1', {way: 'solve', again: true}, 6]);
    reply = '{"type":"answer","text":"table one"}\n{"type":"done"}\n';
    await button('Try again').first().click();
    await page.getByText('table one').first().waitFor();
    expect([sent[2].homework, sent[2].files.length]).toEqual([{way: 'solve', again: true}, 6]);

    // Dropped photos do not go along any more.
    await page.getByRole('button', {name: /^Remove Photos kept/}).click();
    await kept.waitFor({state: 'hidden'});
    await box.fill('thanks');
    await box.press('Enter');
    await page.waitForFunction(() => document.querySelectorAll('[data-testid]').length > 0);
    for (let i = 0; i < 100 && sent.length < 4; i++) await Bun.sleep(50);
    expect([sent[3].homework, sent[3].files]).toEqual([undefined, []]);
  } finally { await browser.close(); }
}, 60000);

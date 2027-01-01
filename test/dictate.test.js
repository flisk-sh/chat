import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const it = test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)));

// A microphone made of nothing: `ask` is how long the browser asks for permission, `fail` the error it gives instead.
async function withPage({ lang, width = 1280, phone = false, ask = 0, fail = '', reply = (route) => route.fulfill({ json: { text: 'words I said' } }) }, run) {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: phone, isMobile: phone });
    const page = await context.newPage();
    await page.addInitScript(({ ask, fail }) => {
      window.mics = []; window.asked = 0;
      const getUserMedia = async () => {
        window.asked++;
        await new Promise((r) => setTimeout(r, ask));
        if (fail) throw new DOMException('no', fail);
        const track = { live: true, stop() { this.live = false; } };
        window.mics.push(track);
        return { getTracks: () => [track] };
      };
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia } });
      window.MediaRecorder = class {
        state = 'inactive'; mimeType = 'audio/webm';
        start() { this.state = 'recording'; }
        stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable({ data: new Blob([new Uint8Array(5000)]) }); this.onstop(); }, 0); }
      };
    }, { ask, fail });
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'localhost') {
        if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada', lang }) });
        if (url.pathname === '/api/transcribe') return reply(route);
        const asset = appAsset(url.pathname);
        if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.locator('.one-row [contenteditable]').waitFor();
    await run(page);
  } finally { await browser.close(); }
}
const dictate = async (page) => {
  await page.locator('.astryx-chat-composer button').first().click();
  await page.getByRole('group', { name: 'Quick tools' }).getByRole('button', { name: 'Dictate', exact: true }).click();
};
const stop = (page) => page.locator('.one-row').getByRole('button', { name: 'Stop and write what I said' });

it('a second press while the browser asks for the microphone starts no second recording, and typing goes on after the words', () => withPage({ ask: 2500 }, async (page) => {
  await dictate(page);
  await page.waitForFunction(() => window.asked === 1);
  await dictate(page);
  await stop(page).click();
  const box = page.locator('.one-row [contenteditable]');
  await page.waitForFunction(() => document.querySelector('.one-row [contenteditable]').innerText.includes('words I said'));
  expect(await page.evaluate(() => [window.asked, window.mics.filter((t) => t.live).length])).toEqual([1, 0]);
  await page.waitForTimeout(200);
  await page.keyboard.type(' and more');
  expect((await box.innerText()).trim()).toBe('words I said and more');
}), 30000);

it('no microphone is not called a blocked one, and Dictate can be pressed again', () => withPage({ fail: 'NotFoundError' }, async (page) => {
  await dictate(page);
  await page.getByText('No microphone found on this device.').first().waitFor({ timeout: 5000 });
  await dictate(page);
  await page.waitForFunction(() => window.asked >= 2, null, { timeout: 5000 });
  expect(await page.evaluate(() => window.asked)).toBe(2);
}), 30000);

it('the microphone beside Send is there without opening a menu: one press listens, the next writes the words', () => withPage({}, async (page) => {
  const mic = page.locator('.one-row').getByRole('button', { name: 'Dictate', exact: true });
  const send = page.locator('.one-row').getByRole('button', { name: 'Send', exact: true });
  const [m, s] = [await mic.boundingBox(), await send.boundingBox()];
  expect(m.x + m.width).toBeLessThanOrEqual(s.x);
  expect(s.x - (m.x + m.width)).toBeLessThan(12);
  await mic.click();
  await stop(page).click();
  await page.waitForFunction(() => document.querySelector('.one-row [contenteditable]').innerText.includes('words I said'));
  await mic.waitFor();
}), 30000);

it('no second recording starts while the words of the first are being written', () => withPage({ reply: async (route) => { await new Promise((r) => setTimeout(r, 1500)); await route.fulfill({ json: { text: 'words I said' } }); } }, async (page) => {
  await dictate(page);
  await stop(page).click();
  await dictate(page);
  await page.waitForFunction(() => document.querySelector('.one-row [contenteditable]').innerText.includes('words I said'));
  expect(await page.evaluate(() => window.asked)).toBe(1);
}), 30000);

for (const lang of ['en', 'de']) {
  it(`on a 320px phone the answer choices, the microphone and Send share one line (${lang})`, () => withPage({ lang, width: 320, phone: true }, async (page) => {
    await page.waitForTimeout(500);
    const tops = await page.locator('.one-row .astryx-segmented-control-item, .one-row .mic button').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(tops.length).toBe(4);
    expect(new Set(tops).size).toBe(1);
  }), 30000);
}

for (const lang of [undefined, 'de', 'ar']) {
  it(`on a 320px phone every button stays inside the message box while it listens (${lang || 'en'})`, () => withPage({ lang, width: 320, phone: true }, async (page) => {
    await page.locator('.astryx-chat-composer button').first().tap();
    await page.locator('dialog[open] [role=presentation] button').first().tap();
    await page.locator('.mic.listening').first().waitFor();
    await page.waitForTimeout(500);
    const out = await page.evaluate(() => {
      const box = document.querySelector('.one-row').getBoundingClientRect();
      return [...document.querySelectorAll('.one-row button:not(dialog *,[popover] *)')].filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width && (r.left < box.left || r.right > box.right || r.bottom > box.bottom || b.scrollWidth > b.clientWidth + 1 || b.scrollHeight > b.clientHeight + 1);
      }).map((b) => b.getAttribute('aria-label') || b.textContent);
    });
    expect(out).toEqual([]);
  }), 30000);
}

it('a failed voice request says what to do, never "Failed to fetch" or a bare status, and the server\'s own sentence stays', async () => {
  for (const [reply, said] of [
    [(route) => route.abort(), 'Could not reach Chat. Check your connection and try again.'],
    [(route) => route.fulfill({ status: 500, body: '<html>' }), 'That did not work. Try again in a minute.'],
    [(route) => route.fulfill({ status: 429, json: { error: 'Come back tomorrow.' } }), 'Come back tomorrow.'],
  ]) await withPage({ reply }, async (page) => {
    await dictate(page);
    await stop(page).click();
    const notice = page.getByText(said, { exact: true }).first();
    await notice.waitFor({ timeout: 5000 });
    expect(await notice.isVisible()).toBe(true);
  });
}, 60000);

import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright';
import { appAsset, chatPage } from '../src/app-page.js';

const executablePath = process.env.CHROMIUM_EXECUTABLE || process.env.CHROMIUM_PATH || chromium.executablePath();
const it = test.skipIf(!existsSync(executablePath) || !existsSync(new URL('../web/dist/app.js', import.meta.url)));
const live = () => window.mics.filter((t) => t.readyState === 'live').length;

it('voice talk: closing it ends the voice and every microphone, a lost microphone is asked for again, the keyboard stays inside', async () => {
  const browser = await chromium.launch({ executablePath });
  try {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.mics = []; window.asked = 0; window.ask = 800; window.level = 0; window.spoken = [];
      const getUserMedia = async () => {
        window.asked++;
        await new Promise((r) => setTimeout(r, window.ask));
        const track = { readyState: 'live', stop() { this.readyState = 'ended'; } };
        window.mics.push(track);
        return { getTracks: () => [track] };
      };
      Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia } });
      window.MediaRecorder = class {
        static isTypeSupported() { return true; }
        constructor(stream) { this.stream = stream; this.state = 'inactive'; this.mimeType = 'audio/webm'; window.rec = this; }
        start() { if (this.stream.getTracks()[0].readyState === 'ended') throw new DOMException('ended', 'NotSupportedError'); this.state = 'recording'; }
        stop() { this.state = 'inactive'; setTimeout(() => { this.ondataavailable({ data: new Blob([new Uint8Array(3000)]) }); this.onstop(); }, 0); }
      };
      window.AudioContext = class {
        resume() { return Promise.resolve(); }
        close() { return Promise.resolve(); }
        createAnalyser() { return { getFloatTimeDomainData: (b) => b.fill(window.level) }; }
        createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
      };
      Object.defineProperty(window, 'speechSynthesis', { value: { speak: (u) => window.spoken.push(u.text), cancel() {}, getVoices: () => [], addEventListener() {} } });
    });
    let voice = 'slow';
    await page.route('**/*', async (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === 'localhost') {
        if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: chatPage({ login: 'ada' }) });
        if (url.pathname === '/api/talk') return route.fulfill({ json: { heard: 'what time is it', text: 'It is noon.', lang: 'en' } });
        if (url.pathname === '/settings/data') return route.fulfill({ json: { usage: [{ key: 'talk', used: 0, limit: 100 }] } });
        if (url.pathname === '/voice') return voice === 'slow' ? undefined : route.fulfill({ status: 502, body: 'x' });
        const asset = appAsset(url.pathname);
        if (asset) return route.fulfill({ contentType: asset.headers.get('content-type'), body: Buffer.from(await asset.arrayBuffer()) });
      }
      return route.fulfill({ json: {} });
    });
    await page.goto('http://localhost/');
    await page.locator('.one-row [contenteditable]').waitFor();
    const talk = async () => {
      await page.locator('.astryx-chat-composer button').first().click();
      await page.getByRole('button', { name: /^Voice talk/ }).click({ timeout: 5000 });
      await page.locator('.earth-talk').waitFor();
    };
    const end = page.locator('.earth-talk').getByRole('button', { name: 'End talk' });
    const focus = () => page.evaluate(() => document.activeElement.getAttribute('aria-label') || document.activeElement.innerText);
    const say = async () => {
      await page.evaluate(() => { window.level = 0.3; });
      await page.waitForTimeout(700);
      await page.evaluate(() => { window.level = 0; });
      await page.locator('.earth-talk.speaking').waitFor();
      await page.waitForTimeout(300);
    };

    // Closed and opened again while the browser still asks: one microphone, and none after the end.
    await talk();
    expect((await end.boundingBox()).height).toBeGreaterThanOrEqual(44);
    await end.click();
    await talk();
    await page.waitForFunction(() => window.mics.length === 2);
    await page.locator('.earth-talk.listening').waitFor();
    expect(await page.evaluate(live)).toBe(1);
    expect(await focus()).toBe('Interrupt or talk again');
    await page.keyboard.press('Tab');
    expect(await focus()).toBe('End talk');
    await page.keyboard.press('Tab');
    expect(await focus()).toBe('Interrupt or talk again');

    // The microphone is unplugged: the circle asks for a new one.
    await page.evaluate(() => { window.ask = 0; window.mics[1].readyState = 'ended'; window.rec.stop(); });
    await page.locator('.earth-talk.idle').waitFor();
    await page.locator('.earth-orb').dispatchEvent('click');
    await page.waitForFunction(() => window.asked === 3);
    await page.locator('.earth-talk.listening').waitFor();

    // Ended while the voice still loads: nothing speaks afterwards.
    await say();
    await end.click();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.spoken)).toEqual([]);
    expect(await page.evaluate(live)).toBe(0);
    expect(await focus()).toContain('More');

    // A voice that fails is replaced by the browser's own voice, once.
    voice = 'broken';
    await talk();
    await page.locator('.earth-talk.listening').waitFor();
    await say();
    expect(await page.evaluate(() => window.spoken)).toEqual(['It is noon.']);
  } finally { await browser.close(); }
}, 30000);

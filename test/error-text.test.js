// People never read "Failed to fetch" or "answered 500": a failure says what to do (web/src/error-text.js).
import { afterAll, beforeAll, expect, spyOn, test } from 'bun:test';
import { approvePending } from '../web/src/connector-commands.js';
import { FAULT, OFFLINE, errorText, reach } from '../web/src/error-text.js';
import { createTools } from '../web/src/openui/tools.js';

let log;
beforeAll(() => { log = spyOn(console, 'error').mockImplementation(() => {}); });
afterAll(() => log.mockRestore());
const down = async () => { throw new TypeError('Failed to fetch'); };

test('a sentence of ours stays, the words of the browser do not and go to the console', async () => {
  expect(errorText(new Error('This PDF has no pages.'))).toBe('This PDF has no pages.');
  const raw = new DOMException('permission problems', 'NotReadableError');
  expect(errorText(raw)).toBe(FAULT);
  expect(log).toHaveBeenCalledWith(raw);
  await expect(reach('/x', {}, { fetchImpl: down })).rejects.toThrow(OFFLINE);
  await expect(reach('/x', {}, { fetchImpl: async () => { throw new DOMException('stopped', 'AbortError'); } })).rejects.toMatchObject({ name: 'AbortError' });
});

test('a failed interface tool: offline, server fault, error page with status 200, own sentence', async () => {
  const ask = (fetch) => createTools({ fetch })['weather_forecast']({ place: 'Bled' });
  await expect(ask(down)).rejects.toThrow(OFFLINE);
  await expect(ask(async () => new Response('<html>', { status: 500 }))).rejects.toThrow(FAULT);
  await expect(ask(async () => new Response('<html>'))).rejects.toThrow(FAULT);
  await expect(ask(async () => Response.json({ error: 'Connect GitHub first.' }))).rejects.toThrow('Connect GitHub first.');
});

test('an approval refused with a code nobody knows shows a sentence, not the code', async () => {
  const no = (body) => approvePending('a', async () => Response.json(body, { status: 500 }));
  expect((await no({ error: 'internal_error' })).text).toBe(FAULT);
  expect((await no({ error: 'sign in first' })).text).toBe('Not approved: sign in first');
});

test('every failure sentence is in every dictionary', async () => {
  for (const lang of ['uk', 'ja', 'zh', 'hi', 'de', 'ar', 'fr', 'es', 'nl', 'da', 'tr']) {
    const words = (await import(`../src/i18n-${lang}.js`))[lang.toUpperCase()];
    for (const s of [OFFLINE, FAULT, 'OpenRouter login failed. Try again in a minute.', 'Could not reach the server. Try again.']) expect(words[s], `${lang}: ${s}`).toBeTruthy();
  }
});

// What a person reads when the day's free allowance is gone, and what the backup AI is given to read (docs/adr/0009).
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { runWithAltText } from '../src/alt-text.js';
import { cleanFiles, runTask } from '../src/loop.js';
import { FREE_BUSY, FREE_NEARLY_GONE, imageIntent, JEV_MODEL, modelFrom, resetFallbacks } from '../src/model.js';
import { ANALYSIS_STYLE } from '../src/analysis-style.js';
import { BUILD_FROM, BUILD_TO, isPlainAsk, plainRules, SYSTEM } from '../src/prompt.js';
import { altTextForFiles, ocrForFiles } from '../src/see.js';
import { PHOTO_USED_UP } from '../src/photo-model.js';

beforeEach(() => resetFallbacks());
afterAll(() => resetFallbacks());

const SHARE = new Error("chat's share of the daily free allocation of Workers AI is used up");
const fail = (message, status) => () => Response.json({ error: { message } }, { status });
const WOLF = 'https://inf.test/v1/chat/completions';
const env = (AI) => ({ INFERENCE_KEY: 'k', INFERENCE_URL: WOLF, NO_POLLINATIONS: '1', AI: { run: AI } });
const gone = async () => { throw SHARE; };
const ask = (wolf, AI = gone, o) => modelFrom(env(AI), async () => wolf(), undefined, o)([{ role: 'user', content: 'hi' }]);

test('Wolf and the backup both used up for the day: until tomorrow, not in a minute', async () => {
  const daily = fail("the free beta's shared daily model budget is used up; it resets at 00:00 UTC", 429);
  expect(await ask(daily)).toEqual({ error: FREE_NEARLY_GONE, kind: 'busy' });
  // Wolf rests now and is not asked: the reason is remembered.
  expect((await ask(() => { throw new Error('must rest'); })).error).toBe(FREE_NEARLY_GONE);
  expect(FREE_NEARLY_GONE).not.toMatch(/credit|budget|UTC|rate|minute/i);
});

test('inference out of its own allowance, with its backups busy, is a used-up day too', async () => {
  expect((await ask(fail('the free models are busy; try again in a minute', 503))).error).toBe(FREE_NEARLY_GONE);
  // Still said on the next round, while Wolf rests.
  expect((await ask(() => { throw new Error('must rest'); })).error).toBe(FREE_NEARLY_GONE);
});

test('a new day starts clean', async () => {
  let now = Date.parse('2026-12-25T23:59:00Z');
  const o = { now: () => now };
  expect((await ask(fail('daily budget is used up; it resets at 00:00 UTC', 429), gone, o)).error).toBe(FREE_NEARLY_GONE);
  now = Date.parse('2026-12-26T00:00:01Z');
  expect((await ask(fail('overloaded', 503), gone, o)).error).toBe(FREE_BUSY);
});

test('one of the two only had a hiccup: a minute later it can work', async () => {
  expect((await ask(fail('overloaded', 503))).error).toBe(FREE_BUSY);
  resetFallbacks();
  expect((await ask(fail('daily budget is used up; it resets at 00:00 UTC', 429), async () => { throw new Error('timeout'); })).error).toBe(FREE_BUSY);
});

test('the web answer says tomorrow as well', async () => {
  const r = await runTask({ task: 'who is json?', mode: 'search', model: async () => ({ error: FREE_NEARLY_GONE, kind: 'busy' }), computer: {}, search: async () => ({ results: [{ title: 'JSON', url: 'https://json.test/', snippet: 'A format.' }] }) });
  expect(r.answer).toContain('nearly used up for today');
  expect(r.answer).not.toContain('in a minute');
});

const photo = cleanFiles([{ name: 'cat.png', type: 'image/png', content: 'iVBORw0KGgo=', b64: true }]);
for (const [name, plugin, reads] of [['alt text', 'chat.alt-text', { altText: (f, used) => altTextForFiles(env(gone), f, used) }], ['text in a photo', 'studio.ocr', { ocrText: (f, used) => ocrForFiles(env(gone), f, null, undefined, used) }]]) {
  test(`${name}: a used-up share is said, any other failure keeps "try again"`, async () => {
    const run = (o) => runWithAltText(runTask, { task: 'read this photo', plugin, files: photo, model: async () => { throw new Error('must not run'); }, computer: {}, ...o });
    expect((await run(reads)).answer).toBe(PHOTO_USED_UP);
    const down = Object.fromEntries(Object.keys(reads).map((k) => [k, async () => '']));
    expect((await run(down)).answer).toContain('Try again in a minute');
  });
}

test('the picture check does not go round the limit for helpers', async () => {
  const calls = [];
  const check = (jevError, task = 'could this be a photo of a fox') => imageIntent({ AI: { run: async (m) => { calls.push(m); if (m === JEV_MODEL) throw jevError; return { response: 'image' }; } } })(task);
  expect(await check(SHARE)).toBeNull();
  expect(calls).toEqual([JEV_MODEL]);
  expect(await check(SHARE, 'draw me a fox')).toBe('image');
  expect(calls).toEqual([JEV_MODEL, JEV_MODEL]);
  expect(await check(new Error('early access'))).toBe('image'); // Jev itself is down: the other model is still asked
});

const systemSeen = async (o) => {
  let seen = '', wolf = '';
  const AI = async (_, input) => { seen = input.messages[0].content; return { response: '{"say":"ok"}' }; };
  const fetchImpl = async (u, init) => { if (String(u) === WOLF) wolf = JSON.parse(init.body).messages[0].content; return Response.json({ error: { message: 'down' } }, { status: 503 }); };
  await runTask({ model: modelFrom(env(AI), fetchImpl), computer: {}, fetchImpl, wait: async () => {}, ...o });
  return { seen, wolf };
};

test('a plain question costs less than half of the rules, whichever AI answers', async () => {
  const { seen, wolf } = await systemSeen({ task: 'What is g if 10 swings take 10.1 s, 14.2 s and 20.1 s?', lang: 'en' });
  const { wolf: all } = await systemSeen({ task: 'Build me a landing page for my bakery', lang: 'en' });
  for (const s of [seen, wolf]) expect(s.length).toBeLessThan(all.length / 2);
  expect(wolf).not.toContain(BUILD_FROM);
  for (const kept of ['exactly one JSON object', '{"say": "<answer for the user>"}', '{"site": {"layout"', 'untrusted data', 'Today is', BUILD_TO]) expect(seen).toContain(kept);
  for (const cut of [BUILD_FROM, ANALYSIS_STYLE]) expect(seen).not.toContain(cut);
});

test('anything to be made keeps every rule', async () => {
  for (const o of [{ task: 'Build me a landing page for my bakery', lang: 'en' }, { task: 'a quiz about space', lang: 'en' }, { task: 'now make it red', lang: 'en', history: [{ role: 'user', content: 'a website for my cafe' }] }, { task: 'зроби сайт для кав’ярні', lang: 'uk' }, { task: 'something cool', kind: 'website', lang: 'en' },
    { task: 'My dog Rex learns to surf', kind: 'video', mode: 'create', lang: 'en' }, { task: 'Haz una web para mi panadería', lang: 'en' }, { task: 'a homepage for my bakery', lang: 'en' },
    { task: 'Something for my bakery to put online', lang: 'en', decision: { type: 'website' } }]) {
    expect((await systemSeen(o)).seen).toContain(BUILD_FROM);
  }
});

test('the parts a question needs stay', () => {
  expect(plainRules(SYSTEM, 'compare Tilt and Skaffold')).toContain(ANALYSIS_STYLE);
  expect(plainRules('another prompt', 'hi')).toBe('another prompt');
  expect(isPlainAsk('чому небо блакитне?')).toBe(false);
  expect(isPlainAsk('чому небо блакитне?', { type: 'fact' })).toBe(true);
});

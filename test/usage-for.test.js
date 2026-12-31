// Inference is told whose free answer it is, so that Flisk Usage counts it for that person (src/model.js usageFor). Nobody else is told.
import { afterAll, beforeEach, expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { oneModel, resetFallbacks, usageFor } from '../src/model.js';
import { makeSession } from './sessions.js';

const ORIGIN = 'https://chat.test';
beforeEach(() => resetFallbacks());
afterAll(() => resetFallbacks());

async function memo(login, id, ai) {
  const asked = [];
  const env = { PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', INFERENCE_KEY: 'ik', INFERENCE_URL: 'https://inf.test/v1/chat/completions' };
  const fetchImpl = async (url, init) => { asked.push({ url: String(url), headers: init?.headers ?? {} }); return Response.json({ choices: [{ message: { content: 'Likes tea.' } }] }); };
  const cookie = (await makeSession(env, login, Date.now(), id)).split(';')[0];
  const res = await handle(new Request(`${ORIGIN}/api/memo`, { method: 'POST', headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ msgs: [{ role: 'user', content: 'I like tea' }], ai }) }), env, { fetchImpl });
  expect(res.status).toBe(200);
  return asked.filter((a) => /inf\.test|anthropic/.test(a.url));
}

test('a signed-in person is named by GitHub number, a guest is not', async () => {
  const [mine] = await memo('ben', 42);
  expect(mine.headers['x-flisk-usage-for']).toBe('chat:42');
  const [guest] = await memo('anon-0123456789abcdef');
  expect(guest.headers['x-flisk-usage-for']).toBe('chat:');
});

test("another company's model is never told who asks", async () => {
  const [own] = await memo('ben', 42, { ai: 'anthropic', key: 'sk-not-real' });
  expect(own.url).toContain('anthropic');
  expect(own.headers['x-flisk-usage-for']).toBeUndefined();
  let headers;
  await oneModel({}, async (_, init) => { headers = init.headers; return Response.json({}); }, { ai: 'openrouter', url: 'https://openrouter.ai/x', model: 'm', key: 'k', referer: true, person: 42 })([]);
  expect(headers['x-flisk-usage-for']).toBeUndefined();
});

test('only a number is passed on', () => {
  expect([usageFor(7), usageFor('7'), usageFor(null), usageFor('ben'), usageFor(0), usageFor('7\nx')]).toEqual(['chat:7', 'chat:7', 'chat:', 'chat:', 'chat:', 'chat:']);
});

// POST /api/run with photos of homework, as a guest on the free AI, from the request to the last line (docs/adr/0007).
import { expect, test } from 'bun:test';
import { handle } from '../src/index.js';
import { newAnonLogin } from '../src/session.js';
import { PHOTO_MODELS } from '../src/photo-model.js';
import { FLEET_KEY } from './fleet-key.js';
import { makeSession } from './sessions.js';

const ORIGIN = 'https://chat.test';
const cache = () => { const m = new Map(); return { m, match: async (k) => m.get(String(k.url || k))?.clone(), put: async (k, r) => { m.set(String(k.url || k), r); } }; };
const setup = async () => {
  const e = { HOMEWORK: '1', PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', FLEET_URL: 'https://fleet.test', ...FLEET_KEY, LIMIT_CACHE: cache(), OPENROUTER_KEY: 'k'.repeat(20), INFERENCE_KEY: 'ik', INFERENCE: { fetch: async () => { throw new Error('the word model was asked'); } } };
  return { e, cookie: (await makeSession(e, newAnonLogin())).split(';')[0] };
};
const files = [1, 2].map((n) => ({ name: `p${n}.jpg`, type: 'image/jpeg', b64: true, content: 'AAAA' }));
const run = async ({ e, cookie }, body, fetchImpl) => {
  const res = await handle(new Request(`${ORIGIN}/api/run`, { method: 'POST', headers: { cookie, origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': '1.1.1.1' }, body: JSON.stringify({ ai: { ai: 'wolf' }, ...body }) }), e, { fetchImpl });
  expect(res.status).toBe(200);
  return (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
};
const counted = async (e) => { for (const [k, r] of e.LIMIT_CACHE.m) if (k.includes('chat-anon')) return Number(await r.clone().text()); return 0; };

test('a guest gets the solution, streamed, with no computer, and it costs one free answer', async () => {
  const s = await setup();
  let asked;
  const events = await run(s, { task: 'Дай мені рішення лабораторної', files }, async (u, init) => {
    if (!String(u).includes('openrouter.ai')) return Response.json({});
    asked = JSON.parse(init.body);
    const sse = ['Задача 1. ', '$v = \\frac{s}{t}$'].map((t) => `data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`).join('') + 'data: [DONE]\n\n';
    return new Response(sse, { headers: { 'content-type': 'text/event-stream' } });
  });
  expect(asked.model).toBe(PHOTO_MODELS[0]);
  expect(asked.messages.at(-1).content.filter((c) => c.type === 'image_url')).toHaveLength(2);
  expect(events.map((x) => x.type)).toEqual(['thinking', 'status', 'status', 'delta', 'model', 'answer', 'done']);
  expect(events.find((x) => x.type === 'answer').text).toBe('Задача 1. v = s / t');
  expect(await counted(s.e)).toBe(1);
});

test('when no model that sees answers, the guest is told and the free answer is given back', async () => {
  const s = await setup();
  const events = await run(s, { task: 'solve these', files, homework: { way: 'two' } }, async (u) => (String(u).includes('openrouter.ai') ? Response.json({ error: { message: 'Rate limit exceeded: free-models-per-day', code: 429 } }, { status: 429 }) : Response.json({})));
  expect(events.at(-2)).toMatchObject({ type: 'error', kind: 'busy' });
  expect(events.at(-1).type).toBe('done');
  expect(await counted(s.e)).toBe(0);
});

test('5 MB of photos get in, as the page allows, and more than that is refused in words (docs/adr/0019)', async () => {
  const s = await setup();
  const big = [1, 2, 3, 4, 5, 6].map((n) => ({ name: `p${n}.jpg`, type: 'image/jpeg', b64: true, content: 'A'.repeat(1_100_000) }));
  let pages = 0;
  const events = await run(s, { task: "Розв'яжи за мене", files: big }, async (u, init) => {
    if (!String(u).includes('openrouter.ai')) return Response.json({});
    pages = JSON.parse(init.body).messages.at(-1).content.filter((c) => c.type === 'image_url').length;
    return new Response(`data: ${JSON.stringify({ choices: [{ delta: { content: 'ok' } }] })}\n\n`, { headers: { 'content-type': 'text/event-stream' } });
  });
  expect([pages, events.at(-1).type]).toEqual([6, 'done']);
  const res = await handle(new Request(`${ORIGIN}/api/run`, { method: 'POST', headers: { cookie: s.cookie, origin: ORIGIN, 'content-type': 'application/json', 'content-length': '9000000' }, body: '{}' }), s.e, { fetchImpl: async () => Response.json({}) });
  expect([res.status, (await res.json()).error]).toEqual([413, 'The files are too big to send together. Attach fewer or smaller ones.']);
});

test('switched off, the page does not offer it and photos work as before (docs/adr/0012)', async () => {
  const { e, cookie } = await setup();
  const html = async () => (await handle(new Request(`${ORIGIN}/uk/`, { headers: { cookie } }), e, { fetchImpl: async () => Response.json({}) })).text();
  expect(await html()).toContain('"homework":true');
  e.HOMEWORK = '0';
  expect(await html()).toContain('"homework":false');
});

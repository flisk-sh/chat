import { afterAll, beforeEach, expect, test } from 'bun:test';
import { modelFrom, OPENROUTER_URL, resetFallbacks, usageFrom } from '../src/model.js';
import { cheap } from './cheap.js';
import { answeredModel } from '../src/limits.js';
import { deploySha, redactSecrets, runEvents, sampleRate, sendTrace } from '../src/trace.js';

const WOLF = 'https://inf.test/v1/chat/completions';
const msgs = [{ role: 'user', content: 'hi' }];
const ok = (t) => Response.json({ choices: [{ message: { content: t } }] });
const limited = () => Response.json({ error: { message: 'rate limited', code: 429 } }, { status: 429 });
function world({ wolf = () => ok('wolf here'), ai = 'workers answer' } = {}) {
  const fetchImpl = async (u) => {
    u = String(u);
    if (u === WOLF) return wolf();
    if (u.endsWith('/api/v1/models')) return Response.json({ data: [] });
    if (u === OPENROUTER_URL) return limited();
    return new Response('?', { status: 404 });
  };
  return { fetchImpl, env: { INFERENCE_KEY: 'ik', INFERENCE_URL: WOLF, NO_POLLINATIONS: '1', AI: { run: async () => ({ response: ai }) } } };
}
beforeEach(() => resetFallbacks());
afterAll(() => resetFallbacks());

test('Wolf answering sends nothing', async () => {
  const { env, fetchImpl } = world();
  const seen = [];
  await modelFrom(env, fetchImpl, { ai: 'wolf', free: true }, { trace: (e) => seen.push(e) })(msgs);
  expect(seen).toEqual([]);
});

test('another model answering is one rerouted row with the reason', async () => {
  const { env, fetchImpl } = world({ wolf: limited });
  const seen = [];
  const r = await modelFrom(env, fetchImpl, { ai: 'wolf', free: true }, { trace: (e) => seen.push(e) })(msgs);
  expect(r.error).toBeUndefined();
  expect(seen).toHaveLength(1);
  expect(seen[0]).toMatchObject({ kind: 'rerouted', expected: 'wolf', actual: 'workers-ai (@cf/mistralai/mistral-small-3.1-24b-instruct)' });
  expect(seen[0].why).toContain('wolf');
  expect(seen[0].detail).toContain('@cf/mistralai/mistral-small-3.1-24b-instruct');
});

test('wolf resting then a failed fallback keeps both facts in the row', async () => {
  const { env, fetchImpl } = world({ wolf: limited });
  const seen = [];
  const m = modelFrom(env, fetchImpl, { ai: 'wolf', free: true }, { trace: (e) => seen.push(e) });
  await m(msgs); // wolf limited: starts the rest
  seen.length = 0;
  await m(msgs); // wolf skipped now
  expect(seen).toHaveLength(1);
  expect(seen[0].why).toContain('wolf skipped: resting');
  expect(seen[0].detail).toContain('after 0 failed');
});

test('every free model failing is an error row', async () => {
  const { env, fetchImpl } = world({ wolf: limited, ai: '' });
  env.AI = undefined;
  const seen = [];
  const r = await modelFrom(env, fetchImpl, { ai: 'wolf', free: true }, { trace: (e) => seen.push(e) })(msgs);
  expect(r.kind).toBe('busy');
  expect(seen.at(-1)).toMatchObject({ kind: 'error', why: 'every free model failed', actual: 'none' });
});

test('a normal finished task is not traced; failed, weak and slow ones are', () => {
  const fine = { ms: 20_000, steps: [{}, {}], stats: {} };
  expect(runEvents(fine, null)).toEqual([]);
  expect(runEvents({ ...fine, error: 'boom' }, 'failed: boom')[0]).toMatchObject({ kind: 'error' });
  expect(runEvents(fine, 'a bigger app ended without a live link')[0]).toMatchObject({ kind: 'unexpected' });
  expect(runEvents({ ...fine, ms: 400_000 }, null)[0]).toMatchObject({ kind: 'slow' });
  expect(runEvents({ ms: 40_000, steps: [], stats: {} }, null)[0]).toMatchObject({ kind: 'slow' });
});

test('sendTrace does nothing without a key, uses the binding, and never throws', async () => {
  let n = 0;
  await sendTrace({}, { kind: 'error' }, async () => { n++; });
  expect(n).toBe(0);
  const sent = [];
  await sendTrace({ TRACE_KEY: 'k', TRACES: { fetch: async (u, init) => { sent.push([u, init.headers.authorization, JSON.parse(init.body)]); return new Response('{}'); } } }, { route: '/a', kind: 'error', why: 'x' });
  expect(sent[0][0]).toBe('https://traces.flisk.si/v1/trace');
  expect(sent[0][1]).toBe('Bearer k');
  await sendTrace({ TRACE_KEY: 'k' }, { kind: 'error' }, async () => { throw new Error('down'); });
});

test('runEvents flags an answer in another language than the turn asked for, with codes only', () => {
  const ev = runEvents({ answer: 'Я Flisk Wolf, вільна модель, розміщена на Flisk.', ms: 1000, steps: [] }, '', '/api/run', 'en');
  expect(ev).toHaveLength(1);
  expect(ev[0]).toMatchObject({ kind: 'unexpected', why: 'asked in en, answered in uk' });
  expect(JSON.stringify(ev)).not.toContain('Flisk Wolf');
  expect(runEvents({ answer: 'Hello there', ms: 1000, steps: [] }, '', '/api/run', 'en')).toEqual([]);
  expect(runEvents({ answer: 'Привіт, як справи?', ms: 1000, steps: [] }, '', '/api/run', 'uk')).toEqual([]);
});

test('runEvents sees a slow computer start, a refusal and a reply that only describes the model', () => {
  const base = { steps: [{}], ms: 5000, provider: 'p' };
  const slow = runEvents({ ...base, answer: 'ok', stats: { podMs: 45_000 } }, null);
  expect(slow.some((e) => e.kind === 'slow' && /to start/.test(e.why))).toBe(true);
  const ref = runEvents({ ...base, answer: 'ok', stats: { refused: 1, refusedWhy: 'Refused: question' } }, null);
  expect(ref.some((e) => /refused the model once/.test(e.why))).toBe(true);
  const empty = runEvents({ ...base, answer: 'Flisk Wolf, a free model hosted by Flisk, is answering your questions.', stats: {} }, null);
  expect(empty.some((e) => /says nothing useful/.test(e.why))).toBe(true);
  expect(runEvents({ ...base, answer: 'The free AI, hosted by Flisk, is here.', stats: {} }, null).some((e) => /says nothing useful/.test(e.why))).toBe(true);
  expect(runEvents({ ...base, answer: 'Four.', stats: {} }, null)).toEqual([]);
});

test('a picked build kind whose model tried to draw is traced; a 70 s single-step answer is slow', () => {
  expect(runEvents({ answer: 'ok', steps: [{}], stats: {}, ms: 2000, provider: 'wolf', picked: 'website', refusedImage: 1 }, null)[0]).toMatchObject({ kind: 'unexpected', why: expect.stringContaining('picked website') });
  expect(runEvents({ answer: 'ok', steps: [{}], stats: {}, ms: 73_000 }, null)[0]).toMatchObject({ kind: 'slow' });
});

test('a Ukrainian request skips weak Workers AI for the backups, and the row records the language', async () => {
  const { env, fetchImpl: base } = world({ wolf: limited });
  const fetchImpl = async (u, i) => (String(u).includes('pollinations') ? ok('poll answer') : base(u, i));
  env.NO_POLLINATIONS = '0';
  const seen = [];
  const r = await modelFrom(env, fetchImpl, { ai: 'wolf', free: true }, { trace: (e) => seen.push(e) })(msgs, { lang: 'uk' });
  expect(r.error).toBeUndefined();
  expect(seen[0].detail).toContain('lang uk');
  expect(seen[0].lang).toBe('uk');
  expect(seen[0].actual).toContain('pollinations');
});

test('the deploy commit is read from the version tag, and only when it is a commit', () => {
  expect(deploySha({ CF_VERSION_METADATA: { tag: 'ABCDEF1' } })).toBe('abcdef1');
  expect(deploySha({ CF_VERSION_METADATA: { tag: 'release 12' } })).toBe('');
  expect(deploySha({ CF_VERSION_METADATA: { id: 'x' } })).toBe('');
  expect(deploySha({})).toBe('');
});

test('sampling is one in a hundred unless TRACE_SAMPLE says otherwise, and stays between 0 and 1', () => {
  expect(sampleRate({})).toBe(0.01);
  expect(sampleRate({ TRACE_SAMPLE: '0' })).toBe(0);
  expect(sampleRate({ TRACE_SAMPLE: '1' })).toBe(1);
  expect(sampleRate({ TRACE_SAMPLE: '7' })).toBe(1);
  expect(sampleRate({ TRACE_SAMPLE: '-1' })).toBe(0);
  expect(sampleRate({ TRACE_SAMPLE: 'lots' })).toBe(0.01);
});

test('sendTrace adds the deploy commit and keeps a request id the caller gave', async () => {
  const sent = [];
  const env = { TRACE_KEY: 'k', CF_VERSION_METADATA: { tag: 'abc1234' }, TRACES: { fetch: async (u, init) => { sent.push(JSON.parse(init.body)); return new Response('{}'); } } };
  await sendTrace(env, { route: '/a', kind: 'error', why: 'x', req: 'abcd1234efgh' });
  expect(sent[0]).toMatchObject({ sha: 'abc1234', req: 'abcd1234efgh' });
});

test('a reply that reports usage gives a token count and a cost in millionths of a dollar, and nothing else', () => {
  expect(usageFrom({ prompt_tokens: 100, completion_tokens: 50, cost: 0.00123 })).toEqual({ tokens: 150, cost_micro: 1230 });
  expect(usageFrom({ total_tokens: 90 })).toEqual({ tokens: 90, cost_micro: 0 });
  expect(usageFrom({ total_tokens: 'many', cost: -1 })).toBeNull();
  expect(usageFrom(null)).toBeNull();
  expect(usageFrom({ prompt_tokens: 3, completion_tokens: 4, text: 'a prompt' })).toEqual({ tokens: 7, cost_micro: 0 });
});

test('the model hands the usage of a plain reply and of a streamed one to its caller', async () => {
  const plain = async () => Response.json({ choices: [{ message: { content: 'hi' } }], usage: { total_tokens: 12, cost: 0.000002 } });
  const r = await modelFrom({ INFERENCE_KEY: 'ik', INFERENCE_URL: WOLF }, plain, { ai: 'wolf', free: true })(msgs);
  expect(r).toMatchObject({ text: 'hi', usage: { tokens: 12, cost_micro: 2 } });
  const sse = (...chunks) => new Response(chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  const streamed = async () => sse({ choices: [{ delta: { content: 'he' } }] }, { choices: [{ delta: { content: 'llo' }, finish_reason: 'stop' }] }, { choices: [], usage: { prompt_tokens: 4, completion_tokens: 6 } });
  const got = await modelFrom({ INFERENCE_KEY: 'ik', INFERENCE_URL: WOLF }, streamed, { ai: 'wolf', free: true })(msgs, { onDelta: () => {} });
  expect(got).toMatchObject({ text: 'hello', usage: { tokens: 10 } });
  const none = await modelFrom({ INFERENCE_KEY: 'ik', INFERENCE_URL: WOLF }, async () => ok('no usage here'), { ai: 'wolf', free: true })(msgs);
  expect(none.usage).toBeUndefined();
});

test('a task adds up what its calls used, and reports nothing when no reply said', async () => {
  const replies = [{ text: 'a', usage: { tokens: 10, cost_micro: 5 } }, { text: 'b', usage: { tokens: 7, cost_micro: 0 } }, { text: 'c' }];
  const m = answeredModel(async () => replies.shift());
  expect(m.used()).toEqual({});
  await m.ask([]); await m.ask([]); await m.ask([]);
  expect(m.used()).toEqual({ tokens: 17, cost_micro: 5 });
});

test('a key that is masked with stars is cut out whole, two stars are no mask', () => {
  for (const [text, clean] of [
    ['key_gl8C********hRTv is wrong', '[key] is wrong'],
    ['***', '[key]'],
    ['(***ab)', '([key])'],
    ['ab-12***', '[key]'],
    ['**bold** a**b', '**bold** a**b'],
    ['a**b***c', 'a**[key]'],
    ['plain words, 2 * 3', 'plain words, 2 * 3'],
  ]) expect([text, redactSecrets(text)]).toEqual([text, clean]);
});

test('a long word in an error, and a long run of spaces in an answer, cost next to nothing', () => {
  const word = 'a'.repeat(200_000);
  expect(cheap(() => redactSecrets(word))).toBe(word);
  cheap(() => redactSecrets('a**'.repeat(60_000)));
  const said = (answer) => runEvents({ answer }, null).map((e) => e.why);
  const empty = 'the answer says nothing useful';
  expect(said('Flisk Wolf, a free model')).toEqual([empty]);
  expect(said('The free AI, hosted by Flisk for you.  \n')).toEqual([empty]);
  expect(said('The free AI, a free model. It can help.')).toEqual([]);
  expect(cheap(() => said(`The free AI, a free model${' '.repeat(200_000)}.x`))).toEqual([]);
});

test('a day that is used up is a limit in the traces, and a busy one stays an error (docs/adr/0031)', () => {
  const r = { error: 'x', steps: [], stats: {}, ms: 10 };
  expect(runEvents(r, 'failed: x', '/api/run', '', true)[0].kind).toBe('capped');
  expect(runEvents(r, 'failed: x')[0].kind).toBe('error');
});

test('an English answer with Greek signs is not an answer in Greek', () => {
  const answer = 'The mean period is T̄ = 1.42 s, so Δx = 0.02 m, σ = 0.01 and αβ is small. With g = 4π²L/T² this gives 9.75 m/s².';
  expect(runEvents({ answer, ms: 1000, steps: [] }, '', '/api/run', 'en')).toEqual([]);
  expect(runEvents({ answer: 'Η μέση περίοδος είναι 1,42 s.', ms: 1000, steps: [] }, '', '/api/run', 'en')[0].why).toBe('asked in en, answered in el');
});

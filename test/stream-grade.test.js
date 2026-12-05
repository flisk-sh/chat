import { describe, expect, test } from 'bun:test';
import { gradeReply, modelFrom } from '../src/model.js';
import { readAiStream, sayStreamer } from '../src/say-stream.js';
import { runEvents } from '../src/trace.js';

const sse = (...toks) => new ReadableStream({ start(c) { const e = new TextEncoder(); for (const t of toks) c.enqueue(e.encode(`data: ${JSON.stringify({ response: t })}\n\n`)); c.enqueue(e.encode('data: [DONE]\n\n')); c.close(); } });

describe('streaming', () => {
  test('say text is cut out of half-written JSON, escapes decoded', () => {
    const out = [];
    const f = sayStreamer((e) => out.push(e.text));
    for (const t of ['{"sa', 'y": "Hel', 'lo wor', 'ld\\n\\u0041', 'B \\"q\\"', '"}']) f(t);
    expect(out.join('')).toBe('Hello world\nAB "q"');
    expect(f.sent()).toBe(true);
  });
  test('another action streams nothing', () => {
    const out = [];
    const f = sayStreamer((e) => out.push(e));
    for (const t of ['{"run": "ls', ' -la"}']) f(t);
    expect(out).toEqual([]);
    expect(f.sent()).toBe(false);
  });
  test('Workers AI event stream is read token by token', async () => {
    const got = [];
    expect(await readAiStream(sse('a', 'b', 'c'), (t) => got.push(t))).toBe('abc');
    expect(got).toEqual(['a', 'b', 'c']);
  });
  test('the inference fallback streams when asked', async () => {
    const chunks = ['{"say":"hi', '"}'];
    const body = new ReadableStream({ start(c) { const e = new TextEncoder(); for (const t of chunks) c.enqueue(e.encode(`data: ${JSON.stringify({ choices: [{ delta: { content: t } }] })}\n\n`)); c.enqueue(e.encode('data: [DONE]\n\n')); c.close(); } });
    const env = { INFERENCE_KEY: 'ik', INFERENCE_URL: 'https://inf.test/v1/chat/completions', INFERENCE_FALLBACK_MODEL: 'fb', NO_POLLINATIONS: '1' };
    const fetchImpl = async (u, init) => {
      const b = JSON.parse(init.body);
      if (b.model !== 'fb') throw new Error('down');
      expect(b.stream).toBe(true);
      return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
    };
    const model = modelFrom(env, fetchImpl, { ai: 'wolf', free: true });
    const got = [];
    const r = await model([{ role: 'user', content: 'hi' }], { onDelta: (t) => got.push(t) });
    expect(r.text).toBe('{"say":"hi"}');
    expect(got.length).toBe(2);
  });
});

describe('Jev grades a reply', () => {
  const ai = (a) => ({ env: { INFERENCE_KEY: 'ik', INFERENCE_URL: 'https://inf.test/v1/chat/completions' }, fetchImpl: async (u, init) => { ai.last = JSON.parse(init.body); if (!a) return new Response('down', { status: 500 }); return Response.json({ choices: [{ message: { content: JSON.stringify({ verdict: { choice: a.choice, confidence: a.confidence } }) } }] }); } });
  const grade = (a) => gradeReply(ai(a).env, ai(a).fetchImpl);
  test('bad with confidence is bad, with the ask and reply as state', async () => {
    const g = await grade({ choice: 'wrong_language', confidence: 0.9 })('hi', 'привіт');
    expect(g).toEqual({ verdict: 'wrong_language', confidence: 0.9, bad: true });
    expect(ai.last.messages.at(-1).content).toContain('ASK: hi');
  });
  test('unsure bad is not acted on; good is not bad; failure is null', async () => {
    expect((await grade({ choice: 'off_topic', confidence: 0.5 })('a', 'b')).bad).toBe(false);
    expect((await grade({ choice: 'good', confidence: 0.99 })('a', 'b')).bad).toBe(false);
    expect(await grade(null)('a', 'b')).toBeNull();
  });
  test('a bad verdict is traced as codes only', () => {
    const ev = runEvents({ answer: 'x', provider: 'p', ms: 1, steps: [], stats: { graded: { verdict: 'off_topic', confidence: 0.9, retried: true } } }, null);
    expect(ev.some((e) => /Jev graded the reply off_topic, asked again/.test(e.why))).toBe(true);
  });
});

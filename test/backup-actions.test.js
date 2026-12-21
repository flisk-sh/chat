import { describe, expect, test } from 'bun:test';
import { modelFrom, resetFallbacks } from '../src/model.js';
import { guardAnswer, parseAction } from '../src/loop.js';
import { startsAction } from '../src/say-stream.js';

// Workers AI decodes each streamed token as JSON when it can, so '":"' arrives as ':' and '2' as a number.
const decoded = (tok) => { try { return JSON.parse(tok); } catch { return tok; } };
const tokens = (text) => text.match(/\{"|":\[\{"|":\{"|":"|","|"\}|\w+|\s+|[^\w\s]/g);
const streamOf = (text) => new ReadableStream({
  start(c) {
    for (const t of tokens(text)) c.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ response: decoded(t) })}\n\n`));
    c.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));
    c.close();
  },
});
const SITE = '{"site":{"layout":"menu","look":"cinematic","title":"Luna Coffee"}}';
const BROKEN = '{"site:{layout:menu,look:cinematic,title:Luna Coffee"}}'; // the shape a visitor saw on 2026-12-21

function envFor(answer) {
  const calls = [];
  const run = async (_, input) => {
    calls.push(!!input.stream);
    return input.stream ? streamOf(answer) : { response: JSON.parse(answer) };
  };
  return { calls, NO_POLLINATIONS: '1', INFERENCE_KEY: 'k', AI: { run } };
}
const wolfDown = async () => new Response('{"error":{"message":"daily budget used up"}}', { status: 429 });
async function ask(env) {
  resetFallbacks();
  const got = [];
  const r = await modelFrom(env, wolfDown, { ai: 'wolf', free: true })([{ role: 'user', content: 'hi' }], { onDelta: (d) => got.push(d) });
  resetFallbacks();
  return { r, got };
}

describe('a page edit answered by the Workers AI backup', () => {
  test('an action is taken whole, so its JSON is valid', async () => {
    const env = envFor(SITE);
    const { r } = await ask(env);
    expect(env.calls).toEqual([true, false]);
    expect(parseAction(r.text)).toMatchObject({ type: 'site', spec: { layout: 'menu', title: 'Luna Coffee' } });
  });

  test('words still stream, with one call', async () => {
    const env = envFor('{"say": "We open at eight"}');
    const { r, got } = await ask(env);
    expect(env.calls).toEqual([true]);
    expect(got.length).toBeGreaterThan(1);
    expect(parseAction(r.text)).toMatchObject({ type: 'say', text: 'We open at eight' });
  });

  test('an action whose quotes were lost is asked for again and never shown', () => {
    expect(parseAction(BROKEN).type).toBe('bad');
    expect(guardAnswer(BROKEN)).toMatchObject({ text: '', empty: true });
  });

  test('only an action other than say stops the stream', () => {
    for (const t of ['{"site', '{"run', '```json\n{"write']) expect(startsAction(t)).toBe(true);
    for (const t of ['{"', '{"sa', '{"say', '{ "say": "hi', 'Hello {name}', '']) expect(startsAction(t)).toBe(false);
  });
});

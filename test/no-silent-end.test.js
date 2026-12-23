// An answer never ends in silence (docs/adr/0009).
import { afterEach, describe, expect, test } from 'bun:test';
import { DeadlineError, heartbeat, withDeadline } from '../src/deadline.js';
import { decide, oneModel } from '../src/model.js';
import { sayStreamer } from '../src/say-stream.js';
import { runTask, watchLine } from '../web/src/api.js';

const realFetch = globalThis.fetch, realLocation = globalThis.location;
afterEach(() => { globalThis.fetch = realFetch; if (realLocation === undefined) delete globalThis.location; else globalThis.location = realLocation; });
const never = () => new Promise(() => {});
const stream = (chunks, { end = true } = {}) => new Response(new ReadableStream({ start(c) { for (const x of chunks) c.enqueue(new TextEncoder().encode(x)); if (end) c.close(); } }), { headers: { 'content-type': 'application/x-ndjson' } });

test('withDeadline gives up on a call that never answers, and lets a quick one through', async () => {
  let late = 0;
  await expect(withDeadline(never(), 5, 'it', () => late++)).rejects.toBeInstanceOf(DeadlineError);
  expect(late).toBe(1);
  expect(await withDeadline(Promise.resolve(3), 1000)).toBe(3);
});

test('a heartbeat beats until it is stopped', async () => {
  let n = 0;
  const stop = heartbeat(() => n++, 5);
  await Bun.sleep(40);
  stop();
  const at = n;
  expect(at).toBeGreaterThan(1);
  await Bun.sleep(20);
  expect(n).toBe(at);
});

describe('a model that goes quiet', () => {
  const chosen = { ai: 'vercel', url: 'https://x.test', model: 'm', key: 'k', ms: 20 };
  test('before the first byte: an error that says it timed out', async () => {
    let signal;
    const r = await oneModel({}, (_u, init) => { signal = init.signal; return never(); }, chosen)([{ role: 'user', content: 'x' }]);
    expect(r).toMatchObject({ kind: 'provider', timedOut: true });
    expect(signal.aborted).toBe(true);
  });
  test('after the headers, in a body that never comes', async () => {
    const r = await oneModel({}, async () => ({ ok: true, status: 200, headers: new Headers(), json: never }), chosen)([{ role: 'user', content: 'x' }]);
    expect(r).toMatchObject({ kind: 'provider', timedOut: true });
  });
  test('the small question that picks a route does not hold the answer', async () => {
    const t0 = Date.now();
    expect(await decide({ AI: { run: never } })('hello')).toBe(null);
    expect(Date.now() - t0).toBeLessThan(4900);
  });
});

test('the words of a model that was given up are forgotten', () => {
  const out = [];
  const say = sayStreamer((e) => out.push(e.text));
  say('{"say": "half an');
  say.reset();
  expect(say.sent()).toBe(false);
  say('{"say": "whole"}');
  expect(out).toEqual(['half an', 'whole']);
});

describe('the page', () => {
  const run = (res, o) => { globalThis.location = { search: '?cogito=0' }; globalThis.fetch = async (_u, init) => (typeof res === 'function' ? res(init) : res); const got = []; return runTask({ task: 'x' }, (e) => got.push(e.type), new AbortController().signal, o).then((r) => ({ r, got })); };
  test('a stream that ends with done is whole, and a ping is not shown', async () => {
    const { r, got } = await run(stream(['{"type":"ping"}\n{"type":"answer","text":"a"}\n', '{"type":"done"}\n']));
    expect(r).toEqual({ status: 200 });
    expect(got).toEqual(['answer', 'done']);
  });
  test('a stream that breaks off is cut', async () => {
    expect((await run(stream(['{"type":"thinking","step":1}\n{"type":"delta","text":"ha"}\n']))).r).toEqual({ status: 200, cut: true });
    expect((await run(stream([]))).r).toEqual({ status: 200, cut: true });
  });
  test('a dead line is given up', async () => {
    const dead = (init) => new Promise((_, no) => init.signal.addEventListener('abort', () => no(init.signal.reason)));
    await expect(run(dead, { quietMs: 15 })).rejects.toThrow('went quiet');
  });
  test('a beat keeps the line alive', async () => {
    let dead = 0;
    const w = watchLine(() => dead++, 60);
    for (let i = 0; i < 5; i++) { await Bun.sleep(20); w.beat(); }
    expect(dead).toBe(0);
    await Bun.sleep(100);
    expect(dead).toBe(1);
    w.stop();
  });
});

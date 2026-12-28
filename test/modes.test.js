import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { parseAction, runTask } from '../src/loop.js';
import { cleanMode, cleanQuery, searchWeb } from '../src/search.js';
import { makeSession } from './sessions.js';
import { fakeD1 } from './d1.js';
import { FLEET_KEY } from './fleet-key.js';

const SCHEMA = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const ORIGIN = 'https://chat.test';
const env = () => ({ DB: fakeD1(SCHEMA), PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's', FLEET_URL: 'https://fleet.test', ...FLEET_KEY, INFERENCE_KEY: 'ik', INFERENCE_URL: 'https://inf.test/v1/chat/completions' });

// A model that plays a script and records every prompt it was sent.
const scripted = (replies) => {
  const seen = [];
  return { seen, ask: async (messages) => { seen.push(messages); return { text: replies.shift() ?? '{"say":"out of script"}' }; } };
};
const fakeComputer = () => {
  const calls = [];
  return {
    calls,
    start: async () => { calls.push('start'); return { data: { id: 'pod1', provider: 'daytona' } }; },
    run: async (_id, command) => { calls.push(`run:${command}`); return { data: { stdout: 'ok\n', stderr: '', exitCode: 0 } }; },
    write: async () => ({ data: {} }),
    read: async () => ({ data: { encoding: 'utf8', content: '' } }),
    stop: async () => { calls.push('stop'); return { status: 200 }; },
  };
};
const RESULTS = [
  { title: 'Bun 1.3 released', url: 'https://bun.sh/blog/bun-v1.3', snippet: 'Bun 1.3 ships a full-stack runtime.' },
  { title: 'Bun docs', url: 'https://bun.sh/docs', snippet: 'Documentation.' },
];

describe('mode and search helpers', () => {
  test('cleanMode keeps the five modes and falls back to chat for anything else', () => {
    for (const m of ['chat', 'build', 'create', 'search', 'computer']) expect(cleanMode(m)).toBe(m);
    for (const bad of [undefined, null, '', 'turbo', 'SEARCH', 42, {}]) expect(cleanMode(bad)).toBe('chat');
  });

  test('cleanQuery flattens control characters and caps the length', () => {
    expect(cleanQuery('  latest\n\tbun   release  ')).toBe('latest bun release');
    expect(cleanQuery('x'.repeat(500)).length).toBe(200);
    expect(cleanQuery(null)).toBe('');
  });

  test('parseAction knows {"search": ...}', () => {
    expect(parseAction('{"search": "bun release date"}')).toEqual({ type: 'search', query: 'bun release date' });
    expect(parseAction('{"search": "  "}').type).toBe('bad'); // an empty search is asked again, like an empty run
  });

  // What search.flisk.si answers to a call of its tool.
  const answers = (data, sent = []) => async (url, init) => { sent.push({ url: String(url), ...JSON.parse(init.body).params }); return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [], structuredContent: data } }); };
  const quiet = { log: () => {} };

  test('a search asks Search for all its sources, and nobody else', async () => {
    const sent = [];
    const r = await searchWeb('  latest\nbun release ', { fetch: answers({ results: RESULTS.map((x) => ({ ...x, source: 'github' })) }, sent), ...quiet });
    expect(sent).toEqual([{ url: 'https://search.flisk.si/mcp', name: 'search_web', arguments: { q: 'latest bun release' } }]);
    expect(r).toEqual({ results: RESULTS.map((x) => ({ ...x, source: 'github' })) });
  });

  test('results are cleaned: no angle brackets, no other links than http, no click ids, each page once, six at most', async () => {
    const page = (i) => ({ title: `Page ${i}`, url: `https://x.example/${i}`, snippet: 's', source: 'flisk' });
    const results = [{ title: 'A <b>title</b>', url: 'https://x.example/0?utm_source=a', snippet: '<img onerror=x>', source: 'flisk' }, { ...page(0), title: 'again' }, { title: 'bad', url: 'javascript:alert(1)' }, null, ...[1, 2, 3, 4, 5, 6, 7].map(page)];
    const r = await searchWeb('x', { fetch: answers({ results }), ...quiet });
    expect(r.results.map((x) => x.url)).toEqual([0, 1, 2, 3, 4, 5].map((i) => `https://x.example/${i}`));
    expect(JSON.stringify(r)).not.toMatch(/[<>]/);
  });

  test('a page that fits only one word of the question is not a source', async () => {
    const r = await searchWeb('x', { fetch: answers({ results: [{ ...RESULTS[0], matchesOnly: 'bun' }, RESULTS[1]], note: 'n' }), ...quiet });
    expect(r.results.map((x) => x.url)).toEqual([RESULTS[1].url]);
  });

  test('with a trusted page among them, only trusted pages and a product by its name are sources; without one, all are', async () => {
    const [one, two, three] = ['a', 'b', 'c'].map((x) => ({ title: x, url: `https://${x}.example/`, snippet: 's', source: 'searxng' }));
    const urls = async (results) => (await searchWeb('x', { fetch: answers({ results }), ...quiet })).results.map((x) => x.url);
    expect(await urls([{ ...one, trusted: true }, two, { ...three, source: 'ranker' }])).toEqual([one.url, three.url]);
    expect(await urls([one, two, { ...three, source: 'ranker' }])).toEqual([one.url, two.url, three.url]);
  });

  test('nothing found and Search not answering are told apart, and neither throws', async () => {
    const error = async (fetch) => (await searchWeb('zzzz', { fetch, ...quiet })).error;
    expect(await error(answers({ results: [] }))).toBe('no web results for "zzzz"');
    for (const down of [answers({ results: [], degraded: true }), async () => new Response('no', { status: 503 }), async () => { throw new Error('down'); }]) expect(await error(down)).toBe('web search is not answering right now');
    expect((await searchWeb('   ', { fetch: async () => null })).error).toContain('words');
  });

  test('the log never carries the search text', async () => {
    const events = [];
    await searchWeb('my private question', { fetch: answers({ results: RESULTS }), log: (e) => events.push(e) });
    expect(events).toMatchObject([{ event: 'search', results: 2 }]);
    expect(JSON.stringify(events)).not.toContain('private');
  });
});

describe('Search mode in the task loop', () => {
  test('chat runs the first search itself, before the model answers: the model gets numbered results and no computer starts', async () => {
    const model = scripted(['{"say":"Bun 1.3 is out [1]."}']);
    const computer = fakeComputer();
    const ev = [];
    const asked = [];
    const r = await runTask({ task: 'what is new in the latest bun release?', mode: 'search', model: model.ask, computer, search: async (q) => { asked.push(q); return { results: RESULTS }; }, emit: (e) => ev.push(e) });
    expect(asked.length).toBe(1);
    expect(asked[0]).toContain('bun');
    expect(r.answer).toContain('Bun 1.3 is out [1].');
    expect(computer.calls).toEqual([]);
    expect(ev.find((e) => e.type === 'websources').results).toEqual(RESULTS);
    // The very first model call already carries the results and the search-mode note.
    const sys = model.seen[0][0].content;
    expect(sys).toContain('SEARCH MODE is on');
    expect(sys).toContain('[1] Bun 1.3 released');
    expect(sys).toContain('https://bun.sh/docs');
  });

  test('the page-facing events never reuse the name "sources" (the page reads ev.sources.length on that one)', async () => {
    const ev = [];
    await runTask({ task: 'bun release', mode: 'search', model: scripted(['{"search":"bun docs"}', '{"say":"ok"}']).ask, computer: fakeComputer(), search: async () => ({ results: RESULTS }), emit: (e) => ev.push(e) });
    expect(ev.filter((e) => e.type === 'websources').length).toBe(2); // the first search and the model's own
    expect(ev.filter((e) => e.type === 'sources').every((e) => Array.isArray(e.sources))).toBe(true);
  });

  test('a model that reaches for a computer in Search mode is sent back once to answer from the web results', async () => {
    const model = scripted(['{"run":"curl https://bun.sh"}', '{"say":"From the results [1]."}']);
    const computer = fakeComputer();
    const r = await runTask({ task: 'bun release', mode: 'search', model: model.ask, computer, search: async () => ({ results: RESULTS }) });
    expect(JSON.stringify(model.seen[1])).toContain('Search mode is on: do not use a computer');
    expect(computer.calls).toEqual([]);
    expect(r.answer).toContain('From the results [1].');
  });

  test('the model may search again with other words; a failed search is reported and it can still answer', async () => {
    const model = scripted(['{"search":"x"}', '{"say":"Nothing found."}']);
    let calls = 0;
    const r = await runTask({ task: 't t t', mode: 'search', model: model.ask, computer: fakeComputer(), search: async () => (++calls === 1 ? { results: RESULTS } : { error: 'no web results for "x"' }) });
    expect(calls).toBe(2);
    expect(r.answer).toContain('Nothing found.');
    expect(JSON.stringify(model.seen[1])).toContain('no web results');
  });

  test('no results at all: the model still answers, with no web note', async () => {
    const model = scripted(['{"say":"I do not know."}']);
    const r = await runTask({ task: 'zzz qqq', mode: 'search', model: model.ask, computer: fakeComputer(), search: async () => ({ error: 'no web results' }) });
    expect(r.answer).toContain('I do not know.');
    expect(model.seen[0][0].content).not.toContain('WEB RESULTS');
  });

  test('stops after 2 searches in all (the first one is chat\'s) and asks for the answer', async () => {
    const model = scripted(Array(4).fill('{"search":"again"}').concat('{"say":"done [1]"}'));
    let n = 0;
    const r = await runTask({ task: 'bun release', mode: 'search', model: model.ask, computer: fakeComputer(), maxSteps: 12, search: async () => { n++; return { results: RESULTS }; } });
    expect(n).toBe(2);
    expect(r.answer).toContain('done [1]');
  });

  test('outside Search mode nothing is searched, a search action is refused, and the mode prompt is absent', async () => {
    const model = scripted(['{"search":"bun"}', '{"say":"ok"}']);
    let n = 0;
    await runTask({ task: 'bun release', mode: 'chat', model: model.ask, computer: fakeComputer(), search: async () => { n++; return { results: RESULTS }; } });
    expect(n).toBe(0);
    expect(JSON.stringify(model.seen[1])).toContain('Web search is off');
    expect(model.seen[0][0].content).not.toContain('SEARCH MODE');
  });
});

describe('Computer mode in the task loop', () => {
  test('an answer with no computer used is sent back once, then the computer does the work', async () => {
    const model = scripted(['{"say":"2+2 is 4"}', '{"run":"python3 -c \\"print(2+2)\\""}', '{"say":"It printed 4."}']);
    const computer = fakeComputer();
    const r = await runTask({ task: 'compute 2+2', mode: 'computer', model: model.ask, computer });
    expect(model.seen[0][0].content).toContain('COMPUTER MODE is on');
    expect(JSON.stringify(model.seen[1])).toContain('Computer mode is on');
    expect(computer.calls[0]).toBe('start');
    expect(computer.calls.some((c) => c.startsWith('run:'))).toBe(true);
    expect(computer.calls.at(-1)).toBe('stop');
    expect(r.answer).toBe('It printed 4.');
  });

  test('chat mode still answers straight away with no computer (unchanged behaviour)', async () => {
    const model = scripted(['{"say":"4"}']);
    const computer = fakeComputer();
    const r = await runTask({ task: '2+2', mode: 'chat', model: model.ask, computer });
    expect(r.answer).toBe('4');
    expect(computer.calls).toEqual([]);
    expect(model.seen[0][0].content).not.toContain('COMPUTER MODE');
  });
});

describe('/api/run with modes', () => {
  const run = async (body, { connected, replies = ['{"search":"bun"}', '{"say":"From the web [1]."}'] }) => {
    const e = env();
    const cookie = (await makeSession(e, 'octo')).split(';')[0];
    const modelPrompts = [];
    const fetchImpl = async (url, init = {}) => {
      const u = new URL(url);
      if (u.host === 'inf.test') {
        modelPrompts.push(JSON.parse(init.body).messages);
        return Response.json({ choices: [{ message: { content: replies.shift() ?? '{"say":"x"}' } }] });
      }
      if (u.host === 'fleet.test') return Response.json({ connections: connected ? { daytona: { hint: 'abcd' } } : {} });
      if (u.host === 'search.flisk.si') return Response.json({ jsonrpc: '2.0', id: 1, result: { content: [], structuredContent: { results: RESULTS } } });
      return Response.json({}, { status: 404 });
    };
    const res = await handle(new Request(`${ORIGIN}/api/run`, { method: 'POST', headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' }, body: JSON.stringify({ task: 'what is new in bun', ...body }) }), e, { fetchImpl });
    return { res, modelPrompts };
  };

  test('Search mode works with NO computer connected and streams sources + answer', async () => {
    const { res, modelPrompts } = await run({ mode: 'search' }, { connected: false });
    expect(res.status).toBe(200);
    const ev = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(ev.find((e) => e.type === 'websources').results.map((x) => x.url)).toContain('https://bun.sh/docs');
    expect(ev.find((e) => e.type === 'answer').text).toBe('From the web [1].');
    expect(modelPrompts[0][0].content).toContain('SEARCH MODE is on');
  });

  test('Computer mode with no computer connected: the model is held to the computer, and the page is asked to start one', async () => {
    const { res, modelPrompts } = await run({ mode: 'computer' }, { connected: false, replies: ['{"say":"it is 4"}', '{"run":"echo 4"}', '{"say":"4"}'] });
    expect(res.status).toBe(200);
    const ev = (await res.text()).trim().split('\n').map((l) => JSON.parse(l));
    expect(modelPrompts[0][0].content).toContain('COMPUTER MODE is on');
    expect(JSON.stringify(modelPrompts[1])).toContain('Computer mode is on'); // the answer with no computer was sent back
    expect(ev.some((e) => e.type === 'needcomputer')).toBe(true);
  });

  test('an unknown mode is treated as chat: neither mode prompt is sent', async () => {
    const { res, modelPrompts } = await run({ mode: 'ultra' }, { connected: false, replies: ['{"say":"hi"}'] });
    expect(res.status).toBe(200);
    await res.text();
    const sys = modelPrompts[0][0].content;
    expect(sys).not.toContain('SEARCH MODE');
    expect(sys).not.toContain('COMPUTER MODE');
  });
});

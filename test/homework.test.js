// Homework from photos (docs/adr/0007).
import { afterEach, describe, expect, test } from 'bun:test';
import { asksHomework } from '../src/homework-ask.js';
import { groupsOf, partsOf, planOf, NO_EYES, TOO_BIG, homeworkLang, homeworkOf as homeworkOfAll, homeworkPrompt, plainMaths, runHomework } from '../src/homework.js';
import { cleanFiles } from '../src/loop.js';
import { FREE_BUSY, modelShown, readStream } from '../src/model.js';
import { PHOTO_MODELS, PHOTO_WORKERS_AI, photoModel } from '../src/photo-model.js';

const homeworkOf = (o) => homeworkOfAll({ on: true, ...o });
const page = (name = 'a.jpg') => ({ name, type: 'image/jpeg', b64: true, content: 'AAAA' });
const files = cleanFiles([page('a.jpg'), page('b.jpg')]);

describe('what is a homework question', () => {
  test('the words people send with photos of tasks', () => {
    for (const t of ['Дай мені рішення лабораторної роботи', "розв'яжи ці задачі", 'Розв’яжи', 'домашнє завдання', 'зроби дз', 'виріши мені', 'реши задачи', 'сделай домашку', 'solve these', 'my homework', 'answer the questions']) expect([t, asksHomework(t)]).toEqual([t, true]);
  });
  test('other words with a photo are not homework', () => {
    for (const t of ['make icons from this', 'що це за ліки?', 'describe this photo', 'дзвони мамі', 'what is this', 'resolve the merge conflict']) expect([t, asksHomework(t)]).toEqual([t, false]);
  });
  test('a press picks the way; words start "solve"; without a photo it is an ordinary message', () => {
    expect(homeworkOf({ asked: { way: 'two' }, task: 'x', files })).toEqual({ way: 'two', again: false });
    expect(homeworkOf({ asked: { way: 'nonsense' }, task: 'solve these', files })).toEqual({ way: 'solve', again: false });
    expect(homeworkOf({ task: 'solve these', files: [] })).toBe(null);
    expect(homeworkOf({ task: 'solve these', files, plugin: 'studio.ocr' })).toBe(null);
  });
  test('switched off, only the task set reaches it (docs/adr/0012)', () => {
    expect(homeworkOf({ on: false, asked: { way: 'solve' }, task: 'solve these', files })).toBe(null);
    expect(homeworkOf({ on: false, asked: { way: 'solve', trial: true }, task: 'solve these', files })).toEqual({ way: 'solve', again: false });
  });
  test('the next question keeps the photos, unless it asks for something else', () => {
    const asked = { way: 'solve', again: true };
    expect(homeworkOf({ asked, task: 'заповни таблицю 1', files })).toEqual({ way: 'solve', again: true });
    expect(homeworkOf({ asked, task: 'build me a website for a bakery', files })).toBe(null);
    expect(homeworkOf({ asked, task: 'weather in London', files })).toBe(null);
  });
});

test('every way tells the model to fill tables, never to invent a measurement, and to write plain formulas', () => {
  for (const way of ['solve', 'two', 'together']) {
    const p = homeworkPrompt(way);
    expect(p).toContain('Never make up a measurement');
    expect(p).toContain('everything that depends on it: put —');
    expect(p).toContain('write the whole table again');
    expect(p).toContain('No LaTeX');
  }
  expect(homeworkPrompt('together')).toContain('Stop there and wait');
});

describe('the language of the answer (docs/adr/0010)', () => {
  const past = [{ role: 'user', content: "розв'яжи ці задачі" }, { role: 'assistant', content: 'Ответ' }];
  test('the words now, then earlier words, then the page language', () => {
    expect(homeworkLang({ task: 'Дай мені рішення', ui: 'de' })).toBe('uk');
    expect(homeworkLang({ task: 'solve these', ui: 'uk' })).toBe('uk');
    expect(homeworkLang({ task: 'solve these', history: past })).toBe('uk');
    expect(homeworkLang({ task: 'löse die Aufgaben für mich und zeig den Weg' })).toBe('de');
  });
  test('short Cyrillic is not guessed to be Russian', () => {
    expect(homeworkLang({ task: 'заповни таблицю 1', ui: 'uk' })).toBe('uk');
    expect(homeworkLang({ task: 'заповни таблицю 1', history: past })).toBe('uk');
    expect(homeworkLang({ task: 'заповни таблицю 1' })).not.toBe('ru');
  });
  test('English says nothing about the wish: the pages decide', () => {
    expect(homeworkLang({ task: 'solve these', ui: 'en' })).toBe('');
    expect(homeworkPrompt('solve')).toContain('Write in the language of the pages');
  });
  test('the model is told the language, and the exception for a language lesson', async () => {
    let system = '';
    await runHomework({ homework: { way: 'solve' }, task: 'Розв’яжи за мене', files, free: true, see: async (m) => { system = m[0].content; return { text: 'x' }; } });
    expect(system).toContain('Write everything in Ukrainian');
    expect(system).toContain('stay in the language that is learned, and every explanation is in Ukrainian');
  });
  test('what chat adds itself is in Ukrainian too', async () => {
    const big = { path: 'b', image: 'image/jpeg', content: 'A'.repeat(1_400_001) };
    const r = await runHomework({ homework: { way: 'solve' }, task: 'Розв’яжи', files: [...files, big], free: true, see: async () => ({ text: 'x' }) });
    expect(r.answer).toContain('не ввійшли у відповідь: 1 із 3');
  });
});

describe('formulas a hand can copy', () => {
  test('LaTeX becomes plain signs', () => {
    expect(plainMaths('\\( v = \\frac{s}{t} \\)')).toBe('v = s / t');
    expect(plainMaths('$$T = 2\\pi\\sqrt{\\frac{l}{g}}$$')).toBe('T = 2π√(l / g)');
    expect(plainMaths('$x^2 + 3 \\cdot 10^{-8}$')).toBe('x² + 3 · 10⁻⁸');
    expect(plainMaths('\\[ \\frac{a+b}{2} \\leq 5\\text{ м} \\]')).toBe('(a+b) / 2 ≤ 5 м');
  });
  test('money, code and unknown commands stay', () => {
    expect(plainMaths('It costs $5 and $10.')).toBe('It costs $5 and $10.');
    expect(plainMaths('C:\\temp')).toBe('C:\\temp');
    expect(plainMaths('\\(\\unknown{x}\\)')).toBe('\\unknown{x}');
  });
});

describe('runHomework', () => {
  const go = async (see, o = {}) => {
    const events = [];
    const r = await runHomework({ homework: { way: 'solve' }, task: 'solve', files, free: true, see, emit: (e) => events.push(e), ...o });
    return { r, events };
  };
  test('all pages go in one request, in order, with the chat before them', async () => {
    let asked;
    const { r, events } = await go(async (m) => { asked = m; return { text: 'done', by: PHOTO_MODELS[0] }; }, { history: [{ role: 'user', content: 'first' }, { role: 'assistant', content: 'table 1 is —' }, { role: 'user', content: 'solve' }] });
    expect(asked.map((m) => m.role)).toEqual(['system', 'user', 'assistant', 'user']);
    expect(asked[3].content.map((c) => c.text?.slice(0, 11) || c.type)).toEqual(['Page 1 of 2', 'image_url', 'Page 2 of 2', 'image_url', '<task>\nsolv']);
    expect(r.answer).toBe('done');
    expect(r.error).toBe(null);
    expect(events.at(-1)).toEqual({ type: 'answer', text: 'done' });
  });
  test('an answer cut at the length limit goes on with the same model', async () => {
    const seen = [];
    const { r } = await go(async (m, o) => { seen.push(o.only); return seen.length === 1 ? { text: 'Task 1. ', cut: true, by: 'm1' } : { text: 'Task 2.', by: 'm1' }; });
    expect(seen).toEqual([undefined, 'm1']);
    expect(r.answer).toBe('Task 1. Task 2.');
  });
  test('an answer that never ends is kept and marked as not finished', async () => {
    const { r, events } = await go(async () => ({ text: 'x', cut: true, by: 'm1' }));
    expect(r.answer).toBe('xxx');
    expect(events.at(-1).type).toBe('error');
  });
  test('a second model starts clean: the half answer of the first goes away', async () => {
    const { events } = await go(async (m, o) => { o.onDelta('half\n'); o.onReroute('a is busy, switching to b'); o.onDelta('whole'); return { text: 'whole', by: 'b' }; });
    expect(events.map((e) => e.type)).toEqual(['thinking', 'status', 'delta', 'retry', 'reroute', 'delta', 'model', 'answer']);
  });
  test('it says so when the AI cannot see, or the photos are too big', async () => {
    const never = async () => { throw new Error('asked'); };
    expect((await go(never, { free: false, vision: false })).r.error).toBe(NO_EYES);
    expect((await go(never, { files: [{ path: 'a', image: 'image/jpeg', content: 'A'.repeat(1_400_001) }] })).r.error).toBe(TOO_BIG);
  });
});

// docs/adr/0019
test('the page hears what is happening: received, busy, asked again, working', async () => {
  let n = 0;
  const thought = `data: ${JSON.stringify({ choices: [{ delta: { content: '', reasoning: 'hm' }, finish_reason: null }] })}\n\n`;
  const word = `data: ${JSON.stringify({ choices: [{ delta: { content: 'done' }, finish_reason: 'stop' }] })}\n\n`;
  const see = photoModel({ OPENROUTER_KEY: 'k'.repeat(20) }, async () => (++n <= PHOTO_MODELS.length
    ? Response.json({ error: { message: 'temporarily rate-limited upstream', code: 429 } }, { status: 429 })
    : new Response(thought + thought + word, { headers: { 'content-type': 'text/event-stream' } })), { wait: async () => {} });
  const ev = [];
  await runHomework({ homework: { way: 'solve' }, task: 'solve', files, free: true, see, emit: (e) => ev.push(e) });
  expect(ev.filter((e) => e.type === 'status').map((e) => e.text)).toEqual(['Photos received: 2. Waiting for the AI', 'Asking the free AI again', 'The AI is reading and solving. The first words usually come in 1 to 2 minutes.']);
  expect(ev.findIndex((e) => /reading and solving/.test(e.text))).toBeLessThan(ev.findIndex((e) => e.type === 'delta'));
});

test('a lab work: printed conditions are given values, one table stays one, and the parts come one after another', () => {
  const p = homeworkPrompt('solve');
  for (const rule of ['A condition or a range that the page sets counts as given', 'One table on the page or in the instructions is one table in your answer', 'go through its numbered steps one by one', 'under its own heading that starts with "## "', 'It never goes into a measured cell']) expect(p).toContain(rule);
});

// docs/adr/0020
describe('part by part', () => {
  const list = '1. Мета\n2. Таблиця\n3. Обробка\n4. Запитання';
  const go = async (see, o = {}) => { const ev = []; const r = await runHomework({ trial: true, plan: { groups: 2 }, homework: { way: 'solve' }, task: 'розв\'яжи', files, free: true, outline: async () => list, see, emit: (e) => ev.push(e), ...o }); return { r, ev, page: ev.reduce((t, e) => (e.type === 'delta' ? t + e.text : e.type === 'retry' ? '' : t), '') }; };
  test('the list comes first, then each group knows what is written before it', async () => {
    const asked = [];
    const { r, ev, page } = await go(async (m, o) => { asked.push(m.map((x) => x.role + ':' + (typeof x.content === 'string' ? x.content : 'pages'))); const text = `## ${asked.length}\nx`; o.onStage('work'); o.onDelta(text); return { text, by: 'm1' }; });
    expect(ev.find((e) => e.type === 'delta').text).toBe(list + '\n\n');
    expect(asked.map((m) => m.at(-1).match(/Write now only (parts \d to \d of \d)/)[1])).toEqual(['parts 1 to 2 of 4', 'parts 3 to 4 of 4']);
    expect(asked[1].map((x) => x.split(':')[0])).toEqual(['system', 'user', 'assistant', 'user', 'assistant', 'user']);
    expect(r.answer).toBe(`${list}\n\n## 1\nx\n\n## 2\nx`);
    expect(page).toBe(r.answer);
    expect(ev.filter((e) => e.type === 'status').at(-1).text).toBe('Solving the next part');
  });
  test('no list, or something else in its place: the solution is asked for in one go', async () => {
    for (const bad of ['', 'Ось розв\'язок: x = 3', '1. only one', list + '\nI solved it all\nand more']) {
      let n = 0;
      const { r } = await go(async (m) => { n++; expect(m).toHaveLength(2); return { text: 'whole', by: 'm1' }; }, { outline: async () => bad });
      expect([n, r.answer]).toEqual([1, 'whole']);
    }
  });
  test('busy at the first group is "busy" with no list left; at the second, what is written stays', async () => {
    const first = await go(async () => ({ error: FREE_BUSY, kind: 'busy' }));
    expect([first.r.answer, first.page, first.ev.at(-1).error]).toEqual(['', '', FREE_BUSY]);
    let n = 0;
    const second = await go(async (_m, o) => { if (++n === 1) return { text: '## 1', by: 'm1' }; o.onDelta('half a\n'); return { error: FREE_BUSY, kind: 'busy' }; });
    expect(second.r.answer).toBe(`${list}\n\n## 1`);
    expect(second.page).toContain('## 1');
    expect(second.page).not.toContain('half a');
    expect(second.ev.at(-1).type).toBe('error');
  });
  test('groups cover every part once, and only a trial may choose a plan', () => {
    expect(groupsOf(8, 3)).toEqual([[1, 2], [3, 5], [6, 8]]);
    expect(groupsOf(3, 4)).toEqual([[1, 1], [2, 2], [3, 3]]);
    expect(partsOf(`1. a\n2. b\n3. ${'x'.repeat(170)}\n4. d\n5. e`)).toEqual([]);
    expect(partsOf('1\\\\. a\n2. b\n3. c\n4. d')).toEqual([]);
    expect(partsOf('Ось частини:\n1) a\n2) **b**\n3) c')).toEqual(['a', 'b', 'c']);
    expect(planOf({ groups: 3, think: 'none' }, false)).toEqual(planOf(null, false));
    expect(planOf({ groups: 99, think: 'max' }, true)).toMatchObject({ groups: planOf(null, false).groups, think: planOf(null, false).think });
  });
  test('a list cut at the length limit is not used, and the next model is asked', async () => {
    let n = 0;
    const see = photoModel({ OPENROUTER_KEY: 'k'.repeat(20) }, async () => Response.json({ choices: [{ message: { content: ++n === 1 ? '1. a\n2. b\n3. c' : list }, finish_reason: n === 1 ? 'length' : 'stop' }] }));
    expect(await see.quick([{ role: 'user', content: 'x' }])).toBe(list);
  });
  test('the list is asked for quickly: every model once, with no waits', async () => {
    const asked = [];
    const see = photoModel({ OPENROUTER_KEY: 'k'.repeat(20) }, async (_u, init) => { const b = JSON.parse(init.body); asked.push([b.model, b.max_tokens, b.reasoning?.effort]); return Response.json({ error: { message: 'rate limit', code: 429 } }, { status: 429 }); }, { wait: async () => { throw new Error('waited'); } });
    expect(await see.quick([{ role: 'user', content: 'x' }])).toBe('');
    expect(asked).toEqual(PHOTO_MODELS.map((m, i) => [m, 1000, i ? undefined : 'none']));
  });
});

test('Workers AI writes as it goes, and its model is not called an OpenRouter one', async () => {
  const sse = ['Задача ', '1.'].map((t) => `data: ${JSON.stringify({ response: t })}\n\n`).join('') + 'data: [DONE]\n\n';
  const asked = [];
  const env = { AI: { run: async (m, o) => { asked.push(!!o.stream); return new Response(sse).body; } } };
  const got = [];
  const r = await photoModel(env)([{ role: 'user', content: 'x' }], { onDelta: (d) => got.push(d) });
  expect(r).toMatchObject({ text: 'Задача 1.', by: PHOTO_WORKERS_AI });
  expect(got).toEqual(['Задача ', '1.']);
  expect(asked).toEqual([true]);
  expect(modelShown(PHOTO_WORKERS_AI)).toBe('gemma-4-26b-a4b-it on Cloudflare');
});

test('why every model said no reaches the task set, and never a person', async () => {
  const see = async () => ({ error: FREE_BUSY, kind: 'busy', detail: 'gemma: HTTP 429' });
  const run = async (trial) => { const ev = []; await runHomework({ trial, homework: { way: 'solve' }, task: 'solve', files, free: true, see, emit: (e) => ev.push(e) }); return ev.at(-1); };
  expect(await run(true)).toEqual({ type: 'error', error: FREE_BUSY, kind: 'busy', detail: 'gemma: HTTP 429' });
  expect(await run(false)).toEqual({ type: 'error', error: FREE_BUSY, kind: 'busy' });
});

describe('the free models that see', () => {
  const ok = (text) => Response.json({ choices: [{ message: { content: text }, finish_reason: 'stop' }] });
  const messages = [{ role: 'user', content: [{ type: 'text', text: 'x' }] }];
  test('a busy one is skipped, and the page hears about it', async () => {
    const asked = [], notes = [];
    const see = photoModel({ OPENROUTER_KEY: 'k'.repeat(20) }, async (_u, init) => { const b = JSON.parse(init.body); asked.push([b.model, b.max_tokens, b.reasoning?.effort]); return asked.length === 1 ? Response.json({ error: { message: 'rate limit', code: 429 } }, { status: 429 }) : ok('hi'); });
    const r = await see(messages, { onReroute: (t) => notes.push(t) });
    expect(r).toMatchObject({ text: 'hi', by: PHOTO_MODELS[1] });
    expect(asked).toEqual([['particle-ai/particle-1:free', 24000, 'low'], ['google/gemma-4-31b-it:free', 8000, undefined]]);
    expect(notes).toEqual(['particle-1 is busy, switching to gemma-4-31b-it']);
  });
  const busy = () => Response.json({ error: { message: 'temporarily rate-limited upstream', code: 429 } }, { status: 429 });
  const env = { OPENROUTER_KEY: 'k'.repeat(20) };
  test('when all are busy it waits, says so, and asks them again', async () => {
    const asked = [], notes = [], waits = [];
    const see = photoModel(env, async (_u, init) => { asked.push(JSON.parse(init.body).model); return asked.length <= PHOTO_MODELS.length ? busy() : ok('hi'); }, { wait: async (ms) => { waits.push(ms); } });
    expect(await see(messages, { onReroute: (t) => notes.push(t) })).toMatchObject({ text: 'hi', by: PHOTO_MODELS[0] });
    expect(asked).toEqual([...PHOTO_MODELS, PHOTO_MODELS[0]]);
    expect(waits).toEqual([5000]);
    expect(notes.at(-1)).toBe('Every free model is busy, trying again in 5 s');
  });
  test('Workers AI is asked after the second round, and the free models three times more after it', async () => {
    const order = [], waits = [];
    const see = photoModel({ ...env, AI: { run: async () => { order.push('workers'); throw new Error('down'); } } }, async () => { order.push('or'); return busy(); }, { wait: async (ms) => { waits.push(ms); } });
    const n = PHOTO_MODELS.length, or = Array(n).fill('or');
    expect(await see(messages)).toMatchObject({ error: FREE_BUSY, kind: 'busy' });
    expect(order).toEqual([...or, ...or, 'workers', ...or, ...or, ...or]);
    expect(waits).toEqual([5000, 15000, 30000, 30000]);
  });
  test('a refused key and a used-up day are not asked again, and a refused key is reported once', async () => {
    for (const [message, code, traces] of [['API key expired', 401, 2], ['Rate limit exceeded: free-models-per-day', 429, 1]]) {
      let calls = 0; const seen = [];
      const see = photoModel(env, async () => { calls++; return Response.json({ error: { message, code } }, { status: code }); }, { wait: async () => { throw new Error('waited'); }, trace: (t) => seen.push(t.why) });
      expect(await see(messages)).toMatchObject({ kind: 'busy' });
      expect(calls).toBe(PHOTO_MODELS.length);
      expect(seen.length).toBe(traces);
      expect(seen.includes("chat's OpenRouter key was refused")).toBe(code === 401);
    }
  });
  test('Workers AI is the last one, and all of them failing is "busy"', async () => {
    const run = [];
    const env = { AI: { run: async (m) => { run.push(m); return { response: 'from cloudflare' }; } } };
    expect(await photoModel(env)(messages)).toMatchObject({ text: 'from cloudflare', by: PHOTO_WORKERS_AI });
    expect(run).toEqual([PHOTO_WORKERS_AI]);
    expect(await photoModel({})(messages)).toMatchObject({ error: FREE_BUSY, kind: 'busy', detail: 'gemma-4-26b-a4b-it: no Workers AI binding' });
  });
});

test('words go to the page a line or about ten words at a time, and none is lost', async () => {
  const words = Array.from({ length: 100 }, (_, i) => `слово${i} `), ev = [];
  await runHomework({ homework: { way: 'solve' }, task: 'solve', files, free: true, emit: (e) => ev.push(e), see: async (_m, o) => { for (const w of words) o.onDelta(w); return { text: words.join(''), by: PHOTO_MODELS[0] }; } });
  const sent = ev.filter((e) => e.type === 'delta').map((e) => e.text);
  expect(sent.join('')).toBe(words.join(''));
  expect(sent.length).toBeLessThan(20);
});

describe('a long answer costs little to read', () => {
  const piece = (delta, more = {}) => `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: null, ...more }] })}\n\n`;
  const thought = piece({ role: 'assistant', content: '', reasoning: 'hm' });
  const stream = (parts, ms = 0) => ({ body: new ReadableStream({ async start(c) { for (const p of parts) { if (ms) await new Promise((r) => setTimeout(r, ms)); c.enqueue(new TextEncoder().encode(p)); } c.close(); } }) });
  const read = (res, limits) => { const got = []; return readStream(res, (d) => got.push(d), { ...limits, alive: (l) => l.startsWith('data:') }).then((r) => ({ ...r, got })); };
  test('one timer for the whole stream, and thinking is not parsed', async () => {
    const setT = globalThis.setTimeout, parse = JSON.parse; let timers = 0, parsed = 0;
    const res = stream([...Array(500).fill(thought), ...Array(20).fill(piece({ content: 'я ' })), piece({ content: '' }, { finish_reason: 'stop' })]);
    globalThis.setTimeout = (...a) => { timers++; return setT(...a); };
    JSON.parse = (...a) => { parsed++; return parse(...a); };
    let r;
    try { r = await read(res, { first: 5000, idle: 5000 }); } finally { globalThis.setTimeout = setT; JSON.parse = parse; }
    expect(r).toMatchObject({ text: 'я '.repeat(20), finish: 'stop' });
    expect(timers).toBe(1);
    expect(parsed).toBe(21);
  });
  test('thinking keeps the model alive, and silence still ends it', async () => {
    expect((await read(stream([...Array(8).fill(thought), piece({ content: 'ok' })], 20), { first: 100, idle: 100 })).text).toBe('ok');
    const dead = { body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode(thought)); } }) };
    await expect(read(dead, { first: 40, idle: 40 })).rejects.toThrow('went quiet');
  });
  test('an error inside a thinking line is still seen', async () => {
    const bad = `data: ${JSON.stringify({ error: { message: 'x' }, choices: [{ delta: { content: '', reasoning: 'a' }, finish_reason: null }] })}\n\n`;
    expect((await read(stream([bad]), { first: 500, idle: 500 })).error).toEqual({ message: 'x' });
  });
});

// #670: the line under a running task keeps moving, its step only goes up, and model switches are one row, not seven.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { runTask } from '../src/loop.js';
import { applyEv, liveStatus, newTurn, partOf, toolRows } from '../web/src/events.js';

test('the server sends the step budget with every step', async () => {
  const events = [];
  await runTask({ task: 'hi', model: async () => ({ text: '{"say":"Hello"}' }), computer: {}, publish: async () => ({}), emit: (e) => events.push(e) });
  const thinking = events.filter((e) => e.type === 'thinking');
  expect(thinking.length).toBeGreaterThan(0);
  expect(thinking[0]).toEqual({ type: 'thinking', step: 1, of: 8 });
});

test('the step shown never goes down: a retry repeats a step, and a backup model starts counting again', () => {
  let t = newTurn('x');
  const shown = [];
  for (const step of [1, 2, 2, 1, 2, 3]) { t = applyEv(t, { type: 'thinking', step, of: 8 }); shown.push(t.step); }
  expect(shown).toEqual([1, 2, 2, 2, 2, 3]);
  expect(t.status).toBe('Thinking…');
  // An older server without the budget still shows the step.
  expect(applyEv(newTurn('x'), { type: 'thinking', step: 4 })).toMatchObject({ step: 4, of: 0 });
});

test('the seconds show after 5 s of waiting and keep counting', () => {
  const t = { ...newTurn('x'), startedAt: 1_000_000, status: 'Thinking…', step: 2, of: 8 };
  expect(liveStatus(t, 1_000_000 + 4_900)).toEqual(['Thinking…', 'step 2 of 8']);
  expect(liveStatus(t, 1_000_000 + 5_000)).toEqual(['Thinking…', 'step 2 of 8', '5 s']);
  expect(liveStatus(t, 1_000_000 + 23_400)).toEqual(['Thinking…', 'step 2 of 8', '23 s']);
  expect(liveStatus({ ...newTurn('x'), startedAt: 1_000_000 }, 1_000_000 + 1000)).toEqual(['Working']);
  expect(liveStatus({ ...t, status: 'Writing files', of: 0 }, 1_000_000)).toEqual(['Writing files', 'step 2']);
});

test('3 writes and a publish are 4 action rows plus one model row, however often the model changed', () => {
  // The run from the issue: 7 model rows (4 ultra, 3 lightning) between the real actions.
  const ultra = 'nemotron-3-ultra-550b-a55b', light = 'nemotron-3.5-lightning';
  const evs = [
    { type: 'model', name: ultra }, { type: 'reroute', text: 'Flisk Wolf is busy, switching to ' + light }, { type: 'model', name: light },
    { type: 'pod_starting' }, { type: 'write', path: 'index.html', bytes: 889 }, { type: 'model', name: ultra },
    { type: 'write', path: 'styles.css', bytes: 1802 }, { type: 'model', name: light }, { type: 'model', name: ultra },
    { type: 'write', path: 'app.js', bytes: 1642 }, { type: 'model', name: ultra },
  ];
  const t = evs.reduce(applyEv, newTurn('x'));
  expect(t.steps.filter((s) => s.name === 'model')).toHaveLength(7);
  const rows = toolRows(t.steps);
  expect(rows.map((s) => s.name)).toEqual(['model', 'computer', 'write', 'write', 'write']);
  expect(rows[0].target).toBe('Answered by ' + ultra + ' · switched model 5 times');
  // One model row is left as it is.
  const one = applyEv(newTurn('x'), { type: 'model', name: ultra }).steps;
  expect(toolRows(one)).toBe(one);
});

test('the page draws the rows through toolRows and the live line through liveStatus', () => {
  const app = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');
  expect(app).toContain('calls={toolRows(t.steps).map(');
  expect(app).toContain('{busy && i === runAt && <LiveStatus t={x.t} />}');
  expect(app).toContain('{liveStatus(t, now).map((part, i) =>');
});

test('each part of the live line is translated on its own: the status by the dictionary, the step by a pattern', async () => {
  const { UK, UK_PATTERNS } = await import('../src/i18n.js');
  const { JA, JA_PATTERNS } = await import('../src/i18n-ja.js');
  const { ZH, ZH_PATTERNS } = await import('../src/i18n-zh.js');
  const tr = (pats, s) => { for (const [re, fn] of pats) { const m = re.exec(s); if (m) return fn(m); } return s; };
  for (const d of [UK, JA, ZH]) expect(typeof d['Thinking…']).toBe('string');
  expect(tr(UK_PATTERNS, 'step 2 of 8')).toBe('крок 2 з 8');
  expect(tr(JA_PATTERNS, 'step 2 of 8')).toBe('ステップ 2/8');
  expect(tr(ZH_PATTERNS, 'step 2 of 8')).toBe('第 2 步，共 8 步');
  expect(tr(UK_PATTERNS, 'step 3')).toBe('крок 3');
});

// docs/adr/0019
test('homework: the server says what it is doing, and the headings say which part is written', () => {
  const at = (t, s) => liveStatus({ ...t, startedAt: 1 }, 1 + s * 1000);
  let t = applyEv(applyEv({ ...newTurn('x'), homework: true }, { type: 'thinking' }), { type: 'status', text: 'Photos received: 6. Waiting for the AI' });
  expect(at(t, 12)).toEqual(['Photos received: 6. Waiting for the AI', '12 s']);
  expect(t.steps).toEqual([]);
  t = applyEv(t, { type: 'delta', text: '1. Мета\n2. Таблиця\n3. Запитання\n' });
  expect(at(t, 70)).toEqual(['Writing the solution', '70 s']);
  t = applyEv(t, { type: 'delta', text: '\n## 1. Мета\nтекст\n1. крок\n\n## 2. Таблиця\n' });
  expect(at(t, 90)).toEqual(['Writing the solution', 'part 2 of 3', '90 s']);
  expect(partOf('Одразу розв’язок\n## Завдання 1\n')).toBe('part 1');
  // The next part is thought about: the page does not say that it writes.
  expect(at(applyEv(t, { type: 'status', text: 'Solving the next part' }), 92)).toEqual(['Solving the next part', 'part 2 of 3', '92 s']);
  t = applyEv(applyEv(t, { type: 'retry' }), { type: 'reroute', text: 'a is busy, switching to b' });
  expect(at(t, 95)).toEqual(['a is busy, switching to b', '95 s']);
});

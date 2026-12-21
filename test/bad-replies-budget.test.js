import { test, expect } from 'bun:test';
import { runTask } from '../src/loop.js';

const scripted = (...texts) => { let i = 0; return async () => ({ text: texts[Math.min(i++, texts.length - 1)] }); };

// A backup model's malformed replies must not use up the step budget (#696).
test('three malformed replies in a row still leave every step for the work', async () => {
  const files = {};
  const computer = {
    start: async () => ({ status: 201, data: { id: 'p1', provider: 'upstash' } }),
    stop: async () => ({ status: 200, data: {} }),
    run: async () => ({ status: 200, data: { exitCode: 0, stdout: '', stderr: '' } }),
    write: async (id, path, content) => ((files[path] = content), { status: 200, data: {} }),
  };
  const result = await runTask({
    task: 'make a tip calculator script', computer, origin: 'https://chat.test', maxSteps: 3,
    model: scripted('{"curl": "x"}', '{"curl": "x"}', '{"curl": "x"}',
      JSON.stringify({ write: { path: '~/a/one.txt', content: 'one' } }),
      JSON.stringify({ write: { path: '~/a/two.txt', content: 'two' } }),
      '{"say": "Done."}'),
  });
  expect(Object.keys(files).sort()).toEqual(['~/a/one.txt', '~/a/two.txt']);
  expect(JSON.stringify(result)).not.toContain('ran out of steps');
});

// #696: three model fail-overs in a row (the first model busy, a backup answers, inside one model call: src/model.js calls
// onReroute and returns the backup's reply) cost no step. A task that needs 4 actions still gets all 4 in a budget of 5
// (4 actions and the answer), and the step shown never passes the budget.
test('three model fail-overs in a row still leave every step for a 4-action task', async () => {
  const files = {};
  const computer = {
    start: async () => ({ status: 201, data: { id: 'p1', provider: 'upstash' } }),
    stop: async () => ({ status: 200, data: {} }),
    run: async () => ({ status: 200, data: { exitCode: 0, stdout: '', stderr: '' } }),
    write: async (id, path, content) => ((files[path] = content), { status: 200, data: {} }),
  };
  const replies = [...['one', 'two', 'three', 'four'].map((n) => JSON.stringify({ write: { path: `~/a/${n}.txt`, content: n } })), '{"say": "Done."}'];
  const backups = ['nemotron-3.5-lightning', 'nemotron-3-ultra-550b-a55b', 'gemma-3-27b'];
  let failovers = 0;
  const model = async (messages, o = {}) => {
    if (failovers < backups.length) o.onReroute?.(`Flisk Wolf is busy, switching to ${backups[failovers++]}`);
    return { text: replies.shift() || '{"say": "Done."}', by: 'backup' };
  };
  const events = [];
  const result = await runTask({ task: 'make four small text files', computer, origin: 'https://chat.test', maxSteps: 5, model, emit: (e) => events.push(e) });
  expect(failovers).toBe(3);
  expect(events.filter((e) => e.type === 'reroute')).toHaveLength(3);
  expect(Object.keys(files).sort()).toEqual(['~/a/four.txt', '~/a/one.txt', '~/a/three.txt', '~/a/two.txt']);
  expect(JSON.stringify(result)).not.toContain('ran out of steps');
  const steps = events.filter((e) => e.type === 'thinking');
  expect(Math.max(...steps.map((e) => e.step))).toBeLessThanOrEqual(5);
  expect(steps.every((e) => e.of === 5)).toBe(true);
});

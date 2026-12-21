// #678: near the end of its budget the model is told how many actions it has left, so a small page ends up as one file in time.
import { expect, test } from 'bun:test';
import { budgetNote, runTask } from '../src/loop.js';

test('the note names the step and the actions left, only in the last three steps before the answer', () => {
  expect(budgetNote(4, 8)).toBe('');
  expect(budgetNote(5, 8)).toBe('\n\nStep 5 of 8: 3 actions left, then reply with "say".');
  expect(budgetNote(7, 8)).toBe('\n\nStep 7 of 8: 1 action left, then reply with "say".');
  expect(budgetNote(8, 8)).toBe('');
  expect(budgetNote(6, 8, true)).toContain('write it as one index.html with its CSS and JS inside, then publish.');
});

const computer = () => {
  const files = {};
  return {
    files,
    start: async () => ({ status: 201, data: { id: 'p1', provider: 'upstash' } }),
    stop: async () => ({ status: 200, data: {} }),
    run: async () => ({ status: 200, data: { exitCode: 0, stdout: 'ok', stderr: '' } }),
    write: async (id, path, content) => ((files[path] = content), { status: 200, data: {} }),
  };
};

test('the model sees the budget once per step, from step 5 of 8, on the newest result', async () => {
  const seen = [];
  const model = async (messages) => {
    seen.push(messages.map((m) => m.content).join('\n'));
    return { text: seen.length < 8 ? JSON.stringify({ run: 'echo ' + seen.length }) : '{"say": "Done."}' };
  };
  await runTask({ task: 'run a few commands', computer: computer(), origin: 'https://chat.test', model });
  const notes = (s) => (s.match(/Step \d of 8: \d actions? left/g) || []);
  expect(notes(seen[3])).toEqual([]);
  expect(notes(seen[4])).toEqual(['Step 5 of 8: 3 actions left']);
  expect(notes(seen[6])).toEqual(['Step 5 of 8: 3 actions left', 'Step 6 of 8: 2 actions left', 'Step 7 of 8: 1 action left']);
  expect(seen[7]).toContain('That was the last action.');
});

test('a retry repeats a step without adding the note twice', async () => {
  const seen = [];
  let calls = 0;
  const model = async (messages) => {
    calls++;
    seen.push(messages.map((m) => m.content).join('\n'));
    if (calls === 6) return { text: '{"curl": "x"}' }; // malformed: retried on the same step
    return { text: calls < 9 ? JSON.stringify({ run: 'echo ' + calls }) : '{"say": "Done."}' };
  };
  await runTask({ task: 'run a few commands', computer: computer(), origin: 'https://chat.test', model });
  for (const s of seen) for (const n of [5, 6, 7]) expect((s.match(new RegExp(`Step ${n} of 8`, 'g')) || []).length).toBeLessThanOrEqual(1);
});

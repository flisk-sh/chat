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

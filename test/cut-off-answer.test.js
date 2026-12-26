import { expect, test } from 'bun:test';
import { runTask } from '../src/loop.js';

// 2026-12-26: a lab report on the live site ended in "T = 1", with no sign that the rest was missing.
const HALF = { text: '{"say":"g = 4π²L/T². For L = 0.50 m: T = 1', cut: true };
const go = async (replies) => {
  const events = [], asked = [];
  const model = async (messages, o) => { asked.push([messages.at(-1).content, o.effort]); return replies.shift(); };
  await runTask({ task: 'Write the conclusion of my report.', lang: 'en', model, computer: {}, emit: (e) => events.push(e), wait: async () => {} });
  return { asked, answers: events.filter((e) => e.type === 'answer').map((e) => e.text) };
};

test('an answer that stopped in the middle is asked for again, shorter and with less thinking', async () => {
  const r = await go([HALF, { text: '{"say":"g is 9.75 m/s²."}' }]);
  expect(r.asked).toHaveLength(2);
  expect(r.asked[1]).toEqual([expect.stringContaining('stopped in the middle'), 'low']);
  expect(r.answers).toEqual(['g is 9.75 m/s².']);
});

test('the missing end is seen without the word of the provider', async () => {
  expect((await go([{ text: HALF.text }, { text: '{"say":"g is 9.75 m/s²."}' }])).answers).toEqual(['g is 9.75 m/s².']);
});

test('cut off twice, or no second answer: the part is shown and ends in dots', async () => {
  for (const second of [HALF, { error: 'busy', kind: 'busy' }]) expect((await go([HALF, second])).answers).toEqual(['g = 4π²L/T². For L = 0.50 m: T = 1…']);
});

test('nearly-JSON that is complete is shown at once', async () => {
  const r = await go([{ text: '{"say":"It is called "g" here."}' }]);
  expect(r.asked).toHaveLength(1);
  expect(r.answers).toEqual(['It is called "g" here.']);
});

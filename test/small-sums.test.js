import { expect, spyOn, test } from 'bun:test';
import { runTask } from '../src/loop.js';
import { FREE_BUSY, FREE_NEARLY_GONE } from '../src/model.js';
import { isSmallSum, sumsRules, taskPrompt } from '../src/prompt.js';

const LAB = 'My three times for 10 swings are 10.1 s, 14.2 s and 20.1 s for 25, 50 and 100 cm. Finish the report with g.';

test('sums with the numbers in the message are told from other asks', () => {
  for (const t of [LAB, 'Порахуй середнє: 10,1 і 14,2', 'what is 17% of 2400?', '3 kg at 9.81, what force?']) expect(isSmallSum(t), t).toBe(true);
  for (const t of ['compare iPhone 16 and 17', 'what is 5 + 7 in python', 'plot 1.5, 2.5 and 3.5', 'build a calculator for 2.5 and 3.5', 'who won in 1998?', 'Is 10.0.0.1 or 192.168.1.1 my router?', 'Which node version, 20.1 or 22.3?', 'Is Rust 1.80 faster than Go 1.23?', 'exchange rate today for 10.5 and 20.5']) expect(isSmallSum(t), t).toBe(false);
  expect(isSmallSum(LAB, { mode: 'computer' })).toBe(false);
});

test('the rule that sends maths to the computer is still in the prompt, and is swapped', () => {
  const system = taskPrompt({ task: LAB, maxSteps: 8 });
  expect(sumsRules(system)).not.toBe(system);
  expect(sumsRules(system)).toContain('The sums in this task are small');
});

const go = async (replies, task = LAB) => {
  const started = [], events = [], asked = [];
  const computer = { start: async () => { started.push(1); return { error: 'no computer here' }; } };
  const model = async (messages) => { asked.push(messages.at(-1).content); return { text: replies.shift() }; };
  await runTask({ task, lang: 'en', model, computer, emit: (e) => events.push(e) });
  return { started, asked, answer: events.find((e) => e.type === 'answer')?.text };
};

test('a small sum that asks for a computer is sent back once, and the report comes without one', async () => {
  const r = await go(['{"run":"python3 -c \\"print(1)\\""}', '{"say":"g = 4π²L/T² gives 9.8 m/s²."}']);
  expect(r.started).toEqual([]);
  expect(r.asked[1]).toContain('No computer is needed');
  expect(r.answer).toContain('9.8 m/s²');
});

test('asked for a second time, the computer starts', async () => {
  expect((await go(['{"run":"echo 1"}', '{"run":"echo 1"}'])).started).toEqual([1]);
});

// 2026-12-26, live site, every free model used up: the lab report waited four minutes and was answered with three papers from arXiv.
const usedUp = async (error, slow = false) => {
  const waits = [], events = [];
  let searched = 0, now = 0;
  const clock = spyOn(Date, 'now').mockImplementation(() => now);
  try {
    await runTask({ task: LAB, lang: 'en', model: async () => { if (slow) now += 90_000; return { error, kind: 'busy' }; }, computer: {}, wait: async (ms) => { waits.push(ms); }, search: async () => { searched++; return { results: [{ title: 'Fill', url: 'https://a.test/', snippet: 'x' }] }; }, emit: (e) => events.push(e) });
  } finally { clock.mockRestore(); }
  return { waits, searched, error: events.find((e) => e.type === 'error')?.error };
};

test('a sum is never answered from a web search', async () => {
  expect(await usedUp(FREE_BUSY)).toEqual({ waits: [5000, 15000], searched: 0, error: FREE_BUSY });
});

test('no more rounds when the day is used up, or when one round took over a minute', async () => {
  expect(await usedUp(FREE_NEARLY_GONE)).toEqual({ waits: [], searched: 0, error: FREE_NEARLY_GONE });
  expect(await usedUp(FREE_BUSY, true)).toEqual({ waits: [], searched: 0, error: FREE_BUSY });
});

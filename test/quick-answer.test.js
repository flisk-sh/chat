import { expect, test } from 'bun:test';
import { asksPlainFact, runTask } from '../src/loop.js';
import { cleanMode } from '../src/search.js';

test('a quick question never executes a returned tool or starts research', async () => {
  const calls = [];
  const result = await runTask({
    task: 'What is a comet?', mode: cleanMode('fast'),
    model: async () => (calls.push('model'), { text: '{"run":"ls"}' }),
    lookupFacts: async () => (calls.push('lookup'), []),
    computer: { start: async () => { calls.push('start'); throw new Error('unexpected startup'); } },
  });
  expect(calls).toEqual(['model']);
  expect(result.answer).toContain('Take your time');
});

test('quick comparisons answer directly and emit the answer once', async () => {
  const events = [];
  const result = await runTask({
    task: 'Compare tea and coffee', mode: 'fast', emit: e => events.push(e),
    model: async messages => {
      expect(messages[0].content).toContain('without tools');
      return { text: 'Coffee usually contains more caffeine.' };
    },
  });
  expect(events).toEqual([{ type: 'answer', text: result.answer }]);
  expect(result.answer).toContain('caffeine');
});

test('Ukrainian weather uses one forecast and one answer without research', async () => {
  let forecasts = 0;
  let answers = 0;
  const fetchImpl = async url => {
    if (String(url).includes('geocoding')) return Response.json({
      results: [{ name: 'London', country: 'UK', latitude: 51.5, longitude: -0.12, population: 9000000 }],
    });
    forecasts++;
    return Response.json({ current: { temperature_2m: 6, weather_code: 3, wind_speed_10m: 11 } });
  };
  let prompt;
  const result = await runTask({
    task: 'Яка погода у Лондоні', lang: 'uk', mode: 'fast', fetchImpl,
    model: async messages => {
      answers++;
      prompt = messages[0].content;
      return { text: 'У Лондоні 6°C, хмарно.' };
    },
  });
  expect(prompt).toContain('London, UK: now 6°C');
  expect(forecasts).toBe(1);
  expect(answers).toBe(1);
  expect(result.answer).toContain('хмарно');
});

test('a regular comparison keeps the ordinary model loop', async () => {
  let prompt;
  await runTask({ task: 'Compare tea and coffee', mode: 'chat',
    model: async messages => {
      prompt = messages[0].content;
      return { text: '{"say":"Tea and coffee differ."}' };
    },
  });
  expect(prompt).toBeTruthy();
  expect(prompt).not.toContain('Give a short direct answer without tools');
});

test('only a plain question takes the quick path: one that needs tools keeps the ordinary loop', () => {
  for (const t of ['What is a comet?', 'who is Ada Lovelace', 'Explain tides', 'Compare tea and coffee']) expect(asksPlainFact(t)).toBe(true);
  for (const t of ['What is in my inbox?', 'What is the price of bitcoin?', 'What is near me?', 'Who is assigned to my Linear issue?', 'How do I get from Ljubljana to Bled?', 'Can you find a pharmacy?', 'What is on https://flisk.sh/ ?', 'What are the latest news?']) expect(asksPlainFact(t)).toBe(false);
});

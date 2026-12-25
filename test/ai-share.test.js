// Chat's share of the account's free Workers AI allowance (src/ai-share.js), on the real `limits` table.
import { Database } from 'bun:sqlite';
import { readFileSync } from 'node:fs';
import { expect, test } from 'bun:test';
import { aboutNeurons, sharedAI } from '../src/ai-share.js';
import { readAiStream } from '../src/say-stream.js';

const MISTRAL = '@cf/mistralai/mistral-small-3.1-24b-instruct';
const WHISPER = '@cf/openai/whisper-large-v3-turbo';
const input = { messages: [{ role: 'user', content: 'a'.repeat(3000) }], max_tokens: 1024 };
const about = Math.ceil(aboutNeurons(MISTRAL, input));

function d1() {
  const sql = new Database(':memory:');
  sql.run(/CREATE TABLE IF NOT EXISTS limits \([\s\S]*?\);/.exec(readFileSync(new URL('../schema.sql', import.meta.url), 'utf8'))[0]);
  return {
    spent: (day = new Date().toISOString().slice(0, 10)) => sql.query("SELECT n FROM limits WHERE day = ? AND scope = 'ai-share'").get(day)?.n ?? 0,
    prepare: (q) => ({ bind: (...v) => ({ first: async () => sql.query(q).get(...v) ?? null, run: async () => sql.query(q).run(...v) }) }),
  };
}
const share = (run, budget, DB = d1(), now) => ({ DB, ai: sharedAI({ AI: { run }, DB, AI_SHARE_NEURONS: String(budget) }, now && { now }) });

test('stops at the budget, and starts again the next day', async () => {
  let calls = 0;
  let now = Date.parse('2026-12-25T10:00:00Z');
  const { ai, DB } = share(async () => (calls++, { response: 'hi' }), about * 2, d1(), () => now);
  await ai.run(MISTRAL, input);
  await ai.run(MISTRAL, input);
  await expect(ai.run(MISTRAL, input)).rejects.toThrow('daily free allocation');
  expect(calls).toBe(2);
  expect(DB.spent('2026-12-25')).toBe(about * 2);
  now = Date.parse('2026-12-26T00:00:01Z');
  await ai.run(MISTRAL, input);
  expect(calls).toBe(3);
});

test('the helper model stops at half of the share, so voice and answers still fit', async () => {
  const { ai } = share(async () => ({ answers: {} }), 20);
  await ai.run('typesafe/jev', { state: 'hi' });
  await ai.run('typesafe/jev', { state: 'hi' });
  await expect(ai.run('typesafe/jev', { state: 'hi' })).rejects.toThrow('daily free allocation');
  await ai.run(MISTRAL, input);
});

test('homework asked by many at once stays in the first half of the share', async () => {
  const GEMMA = '@cf/google/gemma-4-26b-a4b-it';
  const pages = { messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'data:' } }, { type: 'text', text: 'solve' }] }], max_tokens: 8000 };
  const { ai, DB } = share(async () => ({ response: 'x', usage: { prompt_tokens: 2000, completion_tokens: 8000 } }), 1300);
  const asked = await Promise.allSettled(Array.from({ length: 10 }, () => ai.run(GEMMA, pages)));
  expect(asked.filter((a) => a.status === 'fulfilled').length).toBe(2);
  expect(DB.spent()).toBeLessThanOrEqual(650);
  await ai.run(MISTRAL, input); // a backup answer still fits
});

test('counts the tokens an answer used, and nothing for a call that failed', async () => {
  const used = share(async () => ({ response: 'hi', usage: { prompt_tokens: 1000, completion_tokens: 100 } }), 1000);
  await used.ai.run(MISTRAL, input);
  expect(used.DB.spent()).toBe(37); // 31.876 + 5.0488, rounded up
  const failed = share(async () => { throw new Error('down'); }, 1000);
  await expect(failed.ai.run(MISTRAL, input)).rejects.toThrow('down');
  expect(failed.DB.spent()).toBe(0);
});

test('a stream reaches the reader unchanged and is counted by its last line', async () => {
  const lines = ['data: {"response":"Hel"}\n\n', 'data: {"response":"lo"}\n\n', 'data: {"response":"","usage":{"prompt_tokens":1000,"completion_tokens":100,"total_tokens":1100}}\n\n', 'data: [DONE]\n\n'];
  const { ai, DB } = share(async () => new Response(lines.join('')).body, 1000);
  expect(await readAiStream(await ai.run(MISTRAL, { ...input, stream: true }), () => {})).toBe('Hello');
  expect(DB.spent()).toBe(37);
});

test('a stream that says nothing about its tokens keeps the guess', async () => {
  const { ai, DB } = share(async () => new Response('data: {"response":"Hi"}\n\ndata: [DONE]\n\n').body, 1000);
  await new Response(await ai.run(MISTRAL, { ...input, stream: true })).text();
  expect(DB.spent()).toBe(about);
});

test('sound is counted by its length, a picture by its steps', async () => {
  const { ai, DB } = share(async () => ({ text: 'hi', transcription_info: { duration: 60 } }), 1000);
  await ai.run(WHISPER, { audio: 'A'.repeat(400_000) });
  expect(DB.spent()).toBe(47);
  expect(aboutNeurons('@cf/black-forest-labs/flux-1-schnell', { prompt: 'a house', steps: 4 })).toBeCloseTo(57.6);
});

test('a photo in a message is not counted by the length of its data', () => {
  const photo = { messages: [{ role: 'user', content: [{ type: 'text', text: 'read' }, { type: 'image_url', image_url: { url: 'data:image/png;base64,' + 'A'.repeat(1_000_000) } }] }], max_tokens: 0 };
  expect(aboutNeurons('@cf/google/gemma-4-26b-a4b-it', photo)).toBeLessThan(25);
});

test('a counter that is down does not stop chat', async () => {
  const DB = { prepare: () => { throw new Error('no such table'); } };
  expect(await share(async () => ({ response: 'hi' }), 1000, DB).ai.run(MISTRAL, input)).toEqual({ response: 'hi' });
});

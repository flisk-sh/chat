import { describe, expect, test } from 'bun:test';
import { decide } from '../src/model.js';

const ENV = { INFERENCE_KEY: 'ik', INFERENCE_URL: 'https://inf.test/v1/chat/completions', INFERENCE_CLASSIFIER_MODEL: 'cls' };
// A fake inference: answers the structured question as JSON in a chat completion, and keeps the last request.
const ai = (answers) => ({ env: ENV, fetchImpl: async (u, init) => { ai.last = JSON.parse(init.body); if (!answers) return new Response('down', { status: 500 }); return Response.json({ choices: [{ message: { content: JSON.stringify(answers) } }] }); } });
const ch = (choice, confidence) => ({ choice, confidence });
const run = (answers, task, opts) => { const w = ai(answers); return decide(w.env, w.fetchImpl)(task, opts); };
const questions = () => Object.keys(ai.last.messages[0].content.match(/^"\w+":/gm).reduce((o, k) => ({ ...o, [k.slice(1, -2)]: 1 }), {}));

describe('inference decides language and kind of ask', () => {
  test('one call, two typed questions, confident answers returned', async () => {
    const d = await run({ lang: ch('uk', 0.95), type: ch('weather', 0.9) }, 'яка погода у Львові');
    expect(d).toEqual({ lang: 'uk', type: 'weather' });
    expect(ai.last.model).toBe('cls');
    expect(questions()).toEqual(['lang', 'type']);
  });
  test('low confidence answers are dropped', async () => {
    expect(await run({ lang: ch('de', 0.4), type: ch('code', 0.5) }, 'x')).toBeNull();
    expect(await run({ lang: ch('de', 0.9), type: ch('code', 0.5) }, 'x')).toEqual({ lang: 'de', type: '' });
  });
  test('a choice that is not one of the criteria is dropped', async () => {
    expect(await run({ lang: ch('klingon', 0.99), type: ch('code', 0.9) }, 'x')).toEqual({ lang: '', type: 'code' });
  });
  test('failure or no key gives null', async () => {
    expect(await run(null, 'x')).toBeNull();
    expect(decide({})).toBeNull();
  });
});

test('language question is skipped when the word lists already know', async () => {
  await run({ type: ch('code', 0.9) }, 'x', { needLang: false });
  expect(questions()).toEqual(['type']);
  expect(ai.last.messages.at(-1).content.length).toBeLessThanOrEqual(400);
});

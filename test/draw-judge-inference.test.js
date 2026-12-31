import { expect, test } from 'bun:test';
import { imageIntent } from '../src/model.js';

test('the classifier is asked through inference first, and directly only as a backup', async () => {
  const direct = [];
  const answer = { answers: { wants: { type: 'choice', choice: 'image', confidence: 0.99 } } };
  const AI = { run: async () => { direct.push(1); return answer; } };
  expect(await imageIntent({ AI, JUDGE: { fetch: async () => Response.json(answer) } })('a fox please')).toBe('image');
  expect(direct).toHaveLength(0);
  expect(await imageIntent({ AI, JUDGE: { fetch: async () => new Response('no', { status: 502 }) } })('a fox please')).toBe('image');
  expect(direct).toHaveLength(1);
});

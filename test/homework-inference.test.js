import { expect, test } from 'bun:test';
import { homeworkFetch } from '../src/photo-model.js';

const direct = () => { const asked = []; return { asked, fetch: async () => { asked.push(1); return new Response('direct'); } }; };
const through = (res) => ({ HOMEWORK_AI: { fetch: async () => res() } });

test('homework is asked through inference, and a model that is busy is not asked twice', async () => {
  const d = direct();
  const res = await homeworkFetch(through(() => new Response('busy', { status: 429 })), d.fetch)('https://openrouter.ai', {});
  expect(res.status).toBe(429);
  expect(d.asked).toHaveLength(0);
});

test('when inference itself cannot answer, the model is asked directly', async () => {
  for (const res of [() => new Response('no', { status: 503, headers: { 'x-inference-error': '1' } }), () => { throw new Error('down'); }]) {
    const d = direct();
    expect(await (await homeworkFetch(through(res), d.fetch)('https://openrouter.ai', {})).text()).toBe('direct');
  }
});

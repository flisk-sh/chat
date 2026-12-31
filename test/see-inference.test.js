import { expect, test } from 'bun:test';
import { altTextForFiles } from '../src/see.js';

const files = [{ image: true, path: 'a.png', content: 'iVBORw==' }];

test('a picture is read through inference first, and the direct call is only its backup', async () => {
  const direct = [];
  const sent = [];
  const AI = { run: async () => { direct.push(1); return { response: 'from workers ai' }; } };
  const SEE = { fetch: async (url, init) => { sent.push(JSON.parse(init.body)); return Response.json({ text: 'from inference' }); } };
  expect(await altTextForFiles({ AI, SEE }, files)).toBe('from inference');
  expect(direct).toHaveLength(0);
  expect(sent[0].image).toBe('iVBORw==');
  expect(await altTextForFiles({ AI, SEE: { fetch: async () => new Response('no', { status: 502 }) } }, files)).toBe('from workers ai');
});

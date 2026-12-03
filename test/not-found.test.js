import { expect, test } from 'bun:test';
import worker from '../src/index.js';

const ORIGIN = 'https://chat.flisk.si';
const get = (path) => worker.fetch(new Request(`${ORIGIN}${path}`), { SESSION_SECRET: 'x'.repeat(32) });

test('GET on unknown path returns 404 with lightweight body under 4 KB', async () => {
  const res = await get('/nope-xyz-404');
  expect(res.status).toBe(404);
  expect(res.headers.get('content-type')).toContain('text/html');

  const html = await res.text();
  expect(html.length).toBeLessThan(4096);
  expect(html).toContain('<meta name="robots" content="noindex">');
  expect(html).toContain('href="/"');
  expect(html).toContain('Back to chat');
  expect(html).not.toContain('data:image/');
});

test('wrong method on existing routes returns 405 with Allow header, OPTIONS returns 204 (#714)', async () => {
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  for (const path of ['/voice', '/settings', '/settings/data', '/reviews', '/auth/start', '/auth/signout', '/connect/linear/start', '/ja/']) {
    for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
      const res = await worker.fetch(new Request(`${ORIGIN}${path}`, { method }), env);
      expect(res.status).toBe(405);
      expect(res.headers.get('allow')).toBe('GET, HEAD');
    }
  }
  const voiceRes = await worker.fetch(new Request(`${ORIGIN}/voice`, { method: 'POST' }), env);
  expect(voiceRes.headers.get('content-type')).toContain('application/json');
  expect(await voiceRes.json()).toEqual({ error: 'Method Not Allowed' });

  const alexaRes = await worker.fetch(new Request(`${ORIGIN}/alexa`, { method: 'GET' }), env);
  expect(alexaRes.status).toBe(405);
  expect(alexaRes.headers.get('allow')).toBe('POST');
  expect(alexaRes.headers.get('content-type')).toContain('application/json');

  for (const path of ['/', '/voice']) {
    const opt = await worker.fetch(new Request(`${ORIGIN}${path}`, { method: 'OPTIONS' }), env);
    expect(opt.status).toBe(204);
    expect(opt.headers.get('allow')).toBe('GET, HEAD');
  }

  const unknownPost = await worker.fetch(new Request(`${ORIGIN}/nope-xyz-404`, { method: 'POST' }), env);
  expect(unknownPost.status).toBe(404);
});

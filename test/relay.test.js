import { expect, test } from 'bun:test';
import { oneModel } from '../src/model.js';
import { relayFetch } from '../src/relay.js';

const URL_ = 'https://api.openai.com/v1/chat/completions';
const chosen = { ai: 'openai', url: URL_, model: 'm', key: 'test-key-123' };
const ok = () => Response.json({ choices: [{ message: { content: 'hi' } }] });
const spy = (make) => { const seen = []; return { seen, fetch: async (u, init) => { seen.push([u, init]); return make(); } }; };

test('a call with an own key goes through inference, with the key and the address', async () => {
  const relay = spy(ok), direct = spy(ok);
  const r = await oneModel({ RELAY: relay }, direct.fetch, chosen)([{ role: 'user', content: 'x' }]);
  expect(r.text).toBe('hi');
  expect(direct.seen).toHaveLength(0);
  const [, init] = relay.seen[0];
  expect([init.headers['x-flisk-target'], init.headers.authorization]).toEqual([URL_, 'Bearer test-key-123']);
});

test('the direct call answers when inference cannot, and the provider error passes through', async () => {
  for (const make of [() => new Response('', { status: 502, headers: { 'x-inference-error': '1' } }), () => { throw new Error('no entrypoint'); }]) {
    const direct = spy(ok);
    expect((await oneModel({ RELAY: spy(make) }, direct.fetch, chosen)([{ role: 'user', content: 'x' }])).text).toBe('hi');
    expect(direct.seen).toHaveLength(1);
  }
  const direct = spy(ok);
  const res = await relayFetch({ RELAY: spy(() => new Response('', { status: 429 })) }, direct.fetch)(URL_, { headers: {} });
  expect([res.status, direct.seen.length]).toEqual([429, 0]);
});

test('an address inference does not pass on is called directly', async () => {
  const relay = spy(ok), direct = spy(ok);
  await relayFetch({ RELAY: relay }, direct.fetch)('https://text.pollinations.ai/openai', { headers: {} });
  expect([relay.seen.length, direct.seen.length]).toEqual([0, 1]);
});

import { beforeAll, describe, expect, test } from 'bun:test';
import { fleetClient } from '../src/fleet.js';
import { cleanPods } from '../src/index.js';
import { verifyServiceJwt } from '../src/service-jwt.js';

const KID = '202612210923';
const FLEET = 'https://fleet.flisk.si';
let priv, pub;
beforeAll(async () => {
  const p = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const text = async (format, key) => Buffer.from(await crypto.subtle.exportKey(format, key)).toString('base64url');
  [priv, pub] = await Promise.all([text('pkcs8', p.privateKey), text('raw', p.publicKey)]);
});
const recorder = () => {
  const sent = [];
  return { sent, fetchImpl: async (url, init) => (sent.push({ url, ...init }), Response.json({ connections: {} })) };
};
// What fleet lets chat do (src/service-callers.js in flisk-sh/fleet).
const RULES = { actions: ['pod_create', 'pod_run', 'pod_write_file', 'pod_read_file', 'pod_stop', 'pod_share', 'connections', 'connect_provider'], why: ['person', 'cleanup'] };
const claims = ({ headers }, action) =>
  verifyServiceJwt(headers.authorization.replace('Bearer ', ''), { callers: { chat: { ...RULES, keys: { [KID]: pub } } }, aud: FLEET, action, now: Date.now() / 1000 });

describe('signed calls to fleet', () => {
  test('each one is signed for its own action and person, and carries no shared secret', async () => {
    const { sent, fetchImpl } = recorder();
    const c = fleetClient({ [`FS1_KEY_${KID}`]: priv, FLEET_SERVICE_SECRET: 'shared', FLEET_URL: `${FLEET}/` }, 'octo', fetchImpl);
    const calls = [
      [() => c.start(['e2b']), 'pod_create', 'POST', '/v1/pods'],
      [() => c.run('a/b', 'ls'), 'pod_run', 'POST', '/v1/pods/a%2Fb/run'],
      [() => c.write('p', 'f', 'x'), 'pod_write_file', 'PUT', '/v1/pods/p/files'],
      [() => c.read('p', 'a b'), 'pod_read_file', 'GET', '/v1/pods/p/files?path=a%20b'],
      [() => c.share('p', 3000), 'pod_share', 'POST', '/v1/pods/p/public'],
      [() => c.stop('p'), 'pod_stop', 'DELETE', '/v1/pods/p'],
      [() => c.connections(), 'connections', 'GET', '/v1/connections'],
      [() => c.connect('e2b', 'k'), 'connect_provider', 'PUT', '/v1/connections/e2b'],
    ];
    expect(new Set(calls.map((x) => x[1]))).toEqual(new Set(RULES.actions));
    for (const [go, action, method, path] of calls) {
      await go();
      const req = sent.at(-1);
      expect([req.method, req.url]).toEqual([method, FLEET + path]);
      expect(await claims(req, action)).toMatchObject({ iss: 'chat', login: 'octo', why: 'person' });
      expect(req.headers['x-on-behalf-of']).toBeUndefined();
      expect(JSON.stringify(req)).not.toContain('shared');
    }
    expect(new Set(sent.map((r) => r.headers.authorization)).size).toBe(sent.length);
  });

  test('the scheduled stop of due computers says cleanup, for the owner of each', async () => {
    const { sent, fetchImpl } = recorder();
    const stmt = (sql) => ({ bind: () => ({ all: async () => ({ results: sql.startsWith('SELECT') ? [{ id: 'p1', login: 'ada' }] : [] }), run: async () => ({}) }) });
    expect(await cleanPods({ [`FS1_KEY_${KID}`]: priv, DB: { prepare: stmt } }, fetchImpl)).toEqual({ due: 1, stopped: 1 });
    expect(await claims(sent[0], 'pod_stop')).toMatchObject({ login: 'ada', why: 'cleanup' });
  });

  test('without a key it uses the shared secret', async () => {
    const { sent, fetchImpl } = recorder();
    await fleetClient({ FLEET_SERVICE_SECRET: 'shared' }, 'octo', fetchImpl).stop('p');
    expect(sent[0].headers).toMatchObject({ authorization: 'Bearer shared', 'x-on-behalf-of': 'octo' });
  });
});

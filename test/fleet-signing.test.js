import { beforeAll, describe, expect, test } from 'bun:test';
import { fleetClient } from '../src/fleet.js';
import { readFileSync } from 'node:fs';
import { cleanPods, handle } from '../src/index.js';
import { runResult, startRun } from '../src/run.js';
import { verifyServiceJwt } from '../src/service-jwt.js';
import { makeSession } from '../src/session.js';
import { fakeD1 } from './d1.js';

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
  test('each one is signed for its own action and person, and carries no on-behalf-of header', async () => {
    const { sent, fetchImpl } = recorder();
    const c = fleetClient({ [`FS1_KEY_${KID}`]: priv, FLEET_URL: `${FLEET}/` }, 'octo', fetchImpl);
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
    }
    expect(new Set(sent.map((r) => r.headers.authorization)).size).toBe(sent.length);
  });

  test('the scheduled stop of due computers says cleanup, for the owner of each', async () => {
    const { sent, fetchImpl } = recorder();
    const stmt = (sql) => ({ bind: () => ({ all: async () => ({ results: sql.startsWith('SELECT') ? [{ id: 'p1', login: 'ada' }] : [] }), run: async () => ({}) }) });
    expect(await cleanPods({ [`FS1_KEY_${KID}`]: priv, DB: { prepare: stmt } }, fetchImpl)).toEqual({ due: 1, stopped: 1 });
    expect(await claims(sent[0], 'pod_stop')).toMatchObject({ login: 'ada', why: 'cleanup' });
  });

  test('without a key it does not call fleet at all', async () => {
    const { sent, fetchImpl } = recorder();
    expect((await fleetClient({}, 'octo', fetchImpl).stop('p')).error).toMatch(/signing key/);
    expect(sent).toEqual([]);
  });
});

describe('the GitHub id in a signed call (connectors ADR 0136)', () => {
  const SCHEMA = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  const signing = (over = {}) => ({ [`FS1_KEY_${KID}`]: priv, FLEET_URL: FLEET, ...over });
  const idOf = async (req, action) => (await claims(req, action)).githubId;

  test('a page of a signed-in person names their id; an old cookie without one names none', async () => {
    const env = signing({ DB: fakeD1(SCHEMA), SESSION_SECRET: 's'.repeat(32), PUBLIC_ORIGIN: 'https://chat.test' });
    const seen = [];
    for (const id of [42, null]) {
      const { sent, fetchImpl } = recorder();
      const cookie = (await makeSession(env, 'octo', Date.now(), 7, id)).split(';')[0];
      expect((await handle(new Request('https://chat.test/classic', { headers: { cookie } }), env, { fetchImpl })).status).toBe(200);
      const got = await claims(sent.find((r) => String(r.url) === `${FLEET}/v1/connections`), 'connections');
      seen.push([got.login, got.githubId]);
    }
    expect(seen).toEqual([['octo', 42], ['octo', undefined]]);
  });

  test('the scheduled stop takes the id from the people table, and leaves it out for a name with none', async () => {
    const DB = fakeD1(SCHEMA);
    for (const login of ['ada', 'bob', 'cyd']) DB.raw.query("INSERT INTO pods (id, login, created, until) VALUES (?, ?, '2026-01-01', '2026-01-02')").run(login, login);
    DB.raw.query("INSERT INTO people (login, github_id, reused) VALUES ('ada', 7, 0), ('bob', NULL, 1)").run();
    const { sent, fetchImpl } = recorder();
    expect(await cleanPods(signing({ DB }), fetchImpl)).toEqual({ due: 3, stopped: 3 });
    const got = await Promise.all(sent.map((r) => claims(r, 'pod_stop')));
    expect(Object.fromEntries(got.map((c) => [c.login, c.githubId]))).toEqual({ ada: 7, bob: undefined, cyd: undefined });
  });

  test('"review run" names the id of the comment\'s author, also when the computer reports back; a changed id is refused', async () => {
    const { privateKey } = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign']);
    const pem = `-----BEGIN PRIVATE KEY-----\n${Buffer.from(await crypto.subtle.exportKey('pkcs8', privateKey)).toString('base64')}\n-----END PRIVATE KEY-----`;
    const env = signing({ DB: fakeD1(SCHEMA), GITHUB_WEBHOOK_SECRET: 'w', GITHUB_APP_ID: '1', GITHUB_APP_KEY: pem, PUBLIC_ORIGIN: 'https://chat.test' });
    const sent = [];
    const fetchImpl = async (url, init) => (sent.push({ url: String(url), ...init }), Response.json({ id: 'p1', token: 't' }));
    await startRun(env, { repo: 'o/r', pr: 5, installationId: 7, sender: 'octo', senderId: 42, isPrivate: false, fetchImpl, say: async () => {} });
    expect(await idOf(sent[0], 'pod_create')).toBe(42);
    const callback = /https:\/\/chat\.test\/github\/run-result[^' ]+/.exec(JSON.parse(sent[1].body).content)[0];
    const report = (url) => runResult(new Request(url, { method: 'POST', body: 'ok' }), env, { fetchImpl });
    expect((await report(callback.replace('uid=42', 'uid=43'))).status).toBe(401);
    expect((await report(callback.replace('uid=42&', ''))).status).toBe(401);
    sent.length = 0;
    expect((await report(callback)).status).toBe(200);
    expect(await idOf(sent.find((r) => r.url === `${FLEET}/v1/pods/p1`), 'pod_stop')).toBe(42);
  });
});

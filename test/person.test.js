// A person downloads or deletes what chat keeps about them, asked by account.flisk.si (flisk-sh/connectors ADR 0136).
import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { PERSONAL_TABLES } from '../src/forget.js';
import { seal } from '../src/keys.js';
import { signServiceJwt } from '../src/service-jwt.js';
import { fakeD1 } from './d1.js';

const SCHEMA = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const ORIGIN = 'https://chat.test';
const FLEET = 'https://fleet.test';
const KID = '202612221642';
const SECRET = 'k'.repeat(40);
const ALICE = { login: 'alice', githubId: 42 };
const AT = '2026-12-01T00:00:00.000Z';
const b64u = (bytes) => Buffer.from(bytes).toString('base64url');
async function pair() {
  const p = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  return { priv: b64u(await crypto.subtle.exportKey('pkcs8', p.privateKey)), pub: b64u(await crypto.subtle.exportKey('raw', p.publicKey)) };
}
const account = await pair();
const chat = await pair();

const quiet = [];
beforeEach(() => quiet.push(...['log', 'warn', 'error'].map((m) => spyOn(console, m).mockImplementation(() => {}))));
afterEach(() => quiet.splice(0).forEach((s) => s.mockRestore()));

// answers: a piece of an address -> a status, or a function that gives the answer.
function start(answers = {}) {
  const env = { DB: fakeD1(SCHEMA), PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'.repeat(32), KEY_SECRET: SECRET, FLEET_URL: FLEET, GITHUB_CLIENT_ID: 'app', GITHUB_CLIENT_SECRET: 'shh', [`FS1_KEY_${KID}`]: chat.priv, [`FS1_PUB_ACCOUNT_${KID}`]: account.pub };
  const calls = [];
  const all = { 'api.github.com/applications/': 204, ...answers };
  const fetchImpl = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method ?? 'GET', body: String(init.body ?? '') });
    const key = Object.keys(all).find((k) => String(url).includes(k));
    const answer = key ? all[key] : 200;
    if (typeof answer === 'function') return answer();
    return answer === 204 ? new Response(null, { status: 204 }) : Response.json({}, { status: answer });
  };
  const ask = async (method, { who = ALICE, key = account.priv, iss = 'account', action, path = '/person-data', why = 'person', token } = {}) => {
    const jwt = token ?? await signServiceJwt({ iss, kid: KID, aud: ORIGIN, ...who, action: action ?? (method === 'GET' ? 'person_read' : 'person_delete'), why }, key, Date.now() / 1000);
    return handle(new Request(ORIGIN + path, { method, headers: { authorization: `Bearer ${jwt}` } }), env, { fetchImpl });
  };
  return { env, ask, calls };
}
const run = (env, sql, ...args) => env.DB.raw.query(sql).run(...args);
const hex = (name, n) => (Buffer.from(name).toString('hex') + '0'.repeat(16)).slice(0, 15) + n;

// Something in every table that holds a person. id null: rows from before chat kept the GitHub id.
async function fill(env, name, id, { linear = 'oauth:' } = {}) {
  run(env, 'INSERT INTO sites (id, login, html, created) VALUES (?, ?, ?, ?)', hex(name, 1), name, '<p>page</p>', AT);
  run(env, "INSERT INTO kept_sites (id, login, until, active) VALUES (?, ?, '9999-12-31', 1)", hex(name, 1), name);
  run(env, "INSERT INTO site_photos (day, login, n) VALUES ('2026-12-01', ?, 3)", name);
  for (const part of [0, 1]) run(env, "INSERT INTO videos (id, part, login, title, data, created) VALUES (?, ?, ?, 'My film', 'VIDEO-BYTES', ?)", hex(name, 2), part, name, AT);
  for (const part of [0, 1]) run(env, "INSERT INTO drawings (id, name, part, login, data, created) VALUES (?, 'plan.png', ?, ?, 'DRAWING-BYTES', ?)", hex(name, 4), part, name, AT);
  run(env, "INSERT INTO images (id, login, type, prompt, data, created) VALUES (?, ?, 'jpeg', 'a cat', 'IMAGE-BYTES', ?)", hex(name, 3), name, AT);
  run(env, "INSERT INTO ai_settings (login, ai, model, key_enc, updated) VALUES (?, 'anthropic', 'm', ?, ?)", name, await seal(SECRET, `AI-KEY-${name}`), AT);
  run(env, 'INSERT INTO auto_repos (repo, login, updated) VALUES (?, ?, ?)', `${name}/repo`, name, AT);
  run(env, 'INSERT INTO pods (id, login, url, created, until) VALUES (?, ?, NULL, ?, ?)', `pod_e2b_${name}~POD-TOKEN`, name, AT, AT);
  run(env, "INSERT INTO github_tokens (login, token_enc, scope, updated) VALUES (?, ?, 'public_repo', ?)", name, await seal(SECRET, `GH-${name}`), AT);
  run(env, 'INSERT INTO linear_tokens (login, token_enc, updated) VALUES (?, ?, ?)', name, await seal(SECRET, `${linear}LIN-${name}`), AT);
  run(env, "INSERT INTO connector_grants (login, connector, grant_enc, updated) VALUES (?, 'thor', 'SEALED', ?)", name, AT);
  run(env, "INSERT INTO user_days (login, day) VALUES (?, '2026-12-01')", name);
  run(env, "INSERT INTO limits (day, scope, id, n) VALUES ('2026-12-22', 'chat-limit', ?, 4)", name);
  run(env, "INSERT INTO review_runs (created, repo, pr, sender, auto, status) VALUES (?, ?, 1, ?, 0, 'posted')", AT, `${name}/repo`, name);
  if (id !== null) run(env, 'INSERT INTO people (login, github_id) VALUES (?, ?)', name, id);
}
const dump = (env) => Object.fromEntries(PERSONAL_TABLES.map(([t]) => [t, env.DB.raw.query(`SELECT * FROM ${t}${t === 'limits' ? " WHERE scope NOT LIKE 'person-%'" : ''} ORDER BY 1, 2`).all()]));

test('a download holds something from every table of this person, nothing of another, and no key', async () => {
  const { env, ask } = start();
  await fill(env, 'alice', 42);
  await fill(env, 'bob', 7);
  for (const [table, rows] of Object.entries(dump(env))) expect(rows.length, `${table} is empty in this test`).toBeGreaterThan(1);
  const res = await ask('GET');
  expect(res.status).toBe(200);
  const text = await res.text();
  const { service, data } = JSON.parse(text);
  expect(service).toBe('chat');
  expect(data.pages).toEqual([{ link: `${ORIGIN}/s/${hex('alice', 1)}`, created: AT, kept_until: '9999-12-31' }]);
  expect(data.videos).toEqual([{ link: `${ORIGIN}/v/${hex('alice', 2)}.mp4`, title: 'My film', created: AT }]);
  expect(data.drawings).toEqual([{ link: `${ORIGIN}/d/${hex('alice', 4)}/plan.png`, created: AT }]);
  expect(data.pictures).toEqual([{ link: `${ORIGIN}/i/${hex('alice', 3)}.jpg`, prompt: 'a cat', created: AT }]);
  expect(data.computers[0].id).toBe('pod_e2b_alice');
  expect(data.saved_access.map((a) => a.to)).toEqual(['GitHub', 'Linear', 'thor']);
  for (const list of ['photos_drawn_per_day', 'days_you_used_chat', 'automatic_reviews', 'reviews', 'allowance_used', 'ai_for_reviews']) expect(data[list].length, list).toBe(1);
  for (const never of ['bob', 'AI-KEY', 'GH-', 'LIN-', 'SEALED', 'POD-TOKEN', 'BYTES', '_enc']) expect(text).not.toContain(never);
});

test('a deletion stops the computers, ends access at GitHub and Linear, deletes every row, and touches nobody else', async () => {
  const { env, ask, calls } = start();
  await fill(env, 'bob', 7);
  const bob = dump(env);
  await fill(env, 'alice', 42);
  await fill(env, 'alice-new', 42); // the same account after a new name
  const res = await ask('DELETE');
  expect(res.status).toBe(200);
  const { status, stays } = await res.json();
  expect(status).toBe('completed');
  expect(dump(env)).toEqual(bob);
  expect(calls.slice(0, 2).every((c) => c.method === 'DELETE' && c.url.startsWith(`${FLEET}/v1/pods/pod_e2b_alice`))).toBe(true);
  expect(calls.filter((c) => c.url === 'https://api.github.com/applications/app/token').map((c) => JSON.parse(c.body).access_token).sort()).toEqual(['GH-alice', 'GH-alice-new']);
  expect(calls.filter((c) => c.url === 'https://api.linear.app/oauth/revoke').map((c) => new URLSearchParams(c.body).get('token')).sort()).toEqual(['LIN-alice', 'LIN-alice-new']);
  const what = stays.map((s) => s.what);
  expect(what).toContain('Your key for anthropic');
  expect(what).toContain("Chat's access to thor");
  expect(what.join()).not.toMatch(/GitHub|Linear/);
  expect((await ask('DELETE')).status).toBe(200); // again, without harm
});

test('GitHub or Linear does not end the access, or the key was pasted: the person is told, and the deletion finishes', async () => {
  const down = start({ 'api.github.com/applications/': 500, 'api.linear.app': () => { throw new Error('no answer'); } });
  await fill(down.env, 'alice', 42);
  const a = await (await down.ask('DELETE')).json();
  expect(a.status).toBe('completed');
  expect(a.stays.map((s) => s.what).join()).toMatch(/GitHub account.*Linear account/);
  expect(dump(down.env).github_tokens).toEqual([]);

  const pasted = start();
  await fill(pasted.env, 'alice', 42, { linear: 'lin_api_' });
  expect((await (await pasted.ask('DELETE')).json()).stays.map((s) => s.what)).toContain('Your Linear key');
  expect(pasted.calls.some((c) => c.url.includes('linear'))).toBe(false);
});

test('a computer that cannot be stopped: nothing is deleted and no access is ended', async () => {
  for (const answer of [503, () => { throw new Error('no network'); }]) {
    const { env, ask, calls } = start({ 'fleet.test': answer });
    await fill(env, 'alice', 42);
    const before = dump(env);
    expect((await ask('DELETE')).status).toBe(502);
    expect(dump(env)).toEqual(before);
    expect(calls.every((c) => new URL(c.url).origin === FLEET)).toBe(true);
  }
  const gone = start({ 'fleet.test': 404 });
  await fill(gone.env, 'alice', 42);
  expect((await (await gone.ask('DELETE')).json()).status).toBe('completed');
});

test('many computers are stopped in rounds, and nothing else is deleted before the last one', async () => {
  const { env, ask, calls } = start();
  await fill(env, 'alice', 42);
  for (let i = 0; i < 34; i++) run(env, 'INSERT INTO pods (id, login, created, until) VALUES (?, ?, ?, ?)', `pod_e2b_n${i}`, 'alice', AT, AT);
  expect((await (await ask('DELETE')).json()).status).toBe('in_progress');
  expect(calls.length).toBe(30);
  expect(dump(env).sites.length).toBe(1);
  expect((await (await ask('DELETE')).json()).status).toBe('completed');
  expect(dump(env).pods).toEqual([]);
});

test('rows without an id: taken when GitHub says they are this person\'s, else the call fails', async () => {
  const user = (id, created_at) => ({ 'api.github.com/users/alice': () => Response.json({ id, created_at }) });
  const good = start(user(42, '2015-01-01T00:00:00Z'));
  await fill(good.env, 'alice', null);
  expect((await (await good.ask('GET')).json()).data.pages.length).toBe(1);
  expect((await (await good.ask('DELETE')).json()).status).toBe('completed');
  expect(dump(good.env).sites).toEqual([]);
  for (const answers of [user(43, '2015-01-01T00:00:00Z'), user(42, '2026-12-20T00:00:00Z'), { 'api.github.com/users/': 403 }]) {
    const { env, ask } = start(answers);
    await fill(env, 'alice', null);
    const rows = () => ({ ...dump(env), people: null }); // that the name was reused is noted there
    const before = rows();
    expect((await ask('GET')).status).toBe(502);
    expect((await ask('DELETE')).status).toBe(502);
    expect(rows()).toEqual(before);
  }
});

test('the name belongs to another account now: its rows stay shut', async () => {
  const { env, ask } = start();
  await fill(env, 'alice', 7);
  const before = dump(env);
  expect((await (await ask('GET')).json()).data.pages).toEqual([]);
  expect((await ask('DELETE')).status).toBe(200);
  expect(dump(env)).toEqual(before);
});

test('only account gets in, with the right action, for one use, and at most 20 people an hour', async () => {
  const { env, ask } = start();
  await fill(env, 'alice', 42);
  const before = dump(env);
  expect((await handle(new Request(`${ORIGIN}/person-data`), env)).status).toBe(401);
  const many = async () => (await handle(new Request(`${ORIGIN}/person-data?check=limit`), env)).json();
  expect(await many()).toEqual({ service: 'chat', many: false });
  for (const bad of [{ key: (await pair()).priv }, { iss: 'ship' }, { action: 'person_read' }, { why: 'cleanup' }]) expect((await ask('DELETE', bad)).status).toBe(401);
  expect((await ask('DELETE', { who: { login: 'alice' } })).status).toBe(403);
  const token = await signServiceJwt({ iss: 'account', kid: KID, aud: ORIGIN, login: 'zed', githubId: 99, action: 'person_delete', why: 'person' }, account.priv, Date.now() / 1000);
  expect((await ask('DELETE', { token })).status).toBe(200);
  expect((await ask('DELETE', { token })).status).toBe(401);
  for (let i = 1; i < 20; i++) expect((await ask('DELETE', { who: { login: `u${i}`, githubId: 1000 + i } })).status).toBe(200);
  expect((await ask('DELETE')).status).toBe(429);
  expect(await many()).toEqual({ service: 'chat', many: true }); // what GEL asks, to tell the owner
  expect(dump(env)).toEqual(before);
});

test('flisk-sh/secrets can test a new key of account', async () => {
  const { ask } = start();
  expect((await ask('GET', { path: '/fs1/check', action: 'check', why: 'cleanup' })).status).toBe(204);
  expect((await ask('GET', { path: '/fs1/check', action: 'check', why: 'cleanup', key: (await pair()).priv })).status).toBe(401);
});

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { handle } from '../src/index.js';
import { forgetEverything, PERSONAL_TABLES } from '../src/forget.js';
import { makeSession } from '../src/session.js';
import { fakeD1 } from './d1.js';

const SCHEMA = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const ORIGIN = 'https://chat.test';
// Every table of schema.sql with its columns, read from the file so a new table is noticed.
const tables = () => {
  const out = {};
  for (const m of SCHEMA.matchAll(/CREATE TABLE IF NOT EXISTS (\w+) \(([\s\S]*?)\n\);/g)) out[m[1]] = [...m[2].matchAll(/^\s{2}(\w+) /gm)].map((c) => c[1]).filter((c) => !['PRIMARY'].includes(c));
  return out;
};

describe('Delete my data', () => {
  test('every table with a login column is in the deletion list, and the others are named here on purpose', () => {
    const all = tables();
    expect(Object.keys(all).length).toBeGreaterThanOrEqual(16);
    const named = Object.fromEntries(PERSONAL_TABLES);
    for (const [table, cols] of Object.entries(all)) if (cols.includes('login')) expect(named[table]).toBe('login');
    // Tables with no login column: the person's rows are found by another column, or there are none to find.
    const other = Object.keys(all).filter((t) => !all[t].includes('login')).sort();
    expect(other).toEqual(['limits', 'review_runs', 'run_done', 'task_runs']);
    expect(named.limits).toBe('id'); // counters of a signed-in login
    expect(named.review_runs).toBe('sender'); // who asked for the review
    // task_runs has no login at all ("anon" or "user"), and run_done holds only a computer id: nothing there is theirs by name.
    expect(all.task_runs).not.toContain('login');
    for (const [table, col] of PERSONAL_TABLES) expect(all[table]).toContain(col);
  });

  test('deletes every row of one login in every table, and nobody else\'s', async () => {
    const DB = fakeD1(SCHEMA);
    const now = new Date().toISOString();
    const put = (sql, ...a) => DB.raw.query(sql).run(...a);
    for (const who of ['ann', 'bob']) {
      put('INSERT INTO sites (id, login, html, created) VALUES (?, ?, ?, ?)', `s-${who}`, who, '<p>', now);
      put('INSERT INTO kept_sites (id, login, until, active) VALUES (?, ?, ?, 1)', `s-${who}`, who, now);
      put('INSERT INTO site_photos (day, login, n) VALUES (?, ?, 1)', '2026-12-22', who);
      put('INSERT INTO videos (id, part, login, title, data, created) VALUES (?, 0, ?, ?, ?, ?)', `v-${who}`, who, 't', 'AA==', now);
      put('INSERT INTO images (id, login, type, prompt, data, created) VALUES (?, ?, ?, ?, ?, ?)', `i-${who}`, who, 'png', 'p', 'AA==', now);
      put('INSERT INTO ai_settings (login, ai, model, key_enc, updated) VALUES (?, ?, ?, ?, ?)', who, 'openai', 'm', 'k', now);
      put('INSERT INTO auto_repos (repo, login, updated) VALUES (?, ?, ?)', `o/${who}`, who, now);
      put('INSERT INTO pods (id, login, url, created, until) VALUES (?, ?, NULL, ?, ?)', `p-${who}`, who, now, now);
      put('INSERT INTO github_tokens (login, token_enc, scope, updated) VALUES (?, ?, ?, ?)', who, 't', 'public_repo', now);
      put('INSERT INTO linear_tokens (login, token_enc, updated) VALUES (?, ?, ?)', who, 't', now);
      put('INSERT INTO connector_grants (login, connector, grant_enc, updated) VALUES (?, ?, ?, ?)', who, 'x', 'g', now);
      put('INSERT INTO user_days (login, day) VALUES (?, ?)', who, '2026-12-22');
      put('INSERT INTO people (login, github_id) VALUES (?, 1)', who);
      put('INSERT INTO limits (day, scope, id, n) VALUES (?, ?, ?, 1)', '2026-12-22', 'chat', who);
      put('INSERT INTO review_runs (created, repo, pr, sender, auto, status) VALUES (?, ?, 1, ?, 0, ?)', now, 'o/r', who, 'posted');
    }
    put('INSERT INTO site_photos (day, login, n) VALUES (?, ?, 5)', '2026-12-22', '*'); // the row for everybody
    const stopped = [];
    const env = { DB, FLEET_URL: 'https://fleet.test' };
    const counts = await forgetEverything(env, 'ann', async (u, init) => (stopped.push(String(u)), new Response('{}', { status: 200 })));
    expect(Object.keys(counts).sort()).toEqual(PERSONAL_TABLES.map(([t]) => t).sort());
    for (const [table, col] of PERSONAL_TABLES) {
      expect(DB.raw.query(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = 'ann'`).get().n).toBe(0);
      expect(DB.raw.query(`SELECT COUNT(*) AS n FROM ${table} WHERE ${col} = 'bob'`).get().n).toBe(1);
    }
    expect(DB.raw.query("SELECT n FROM site_photos WHERE login = '*'").get().n).toBe(5);
  });

  test('a deletion that fails half way keeps the name\'s row, with its reused mark', async () => {
    const DB = fakeD1(SCHEMA);
    DB.raw.query("INSERT INTO people (login, github_id, reused) VALUES ('ann', NULL, 1)").run();
    DB.raw.exec('DROP TABLE review_runs');
    await expect(forgetEverything({ DB }, 'ann')).rejects.toThrow();
    expect(DB.raw.query("SELECT reused FROM people WHERE login = 'ann'").get()).toEqual({ reused: 1 });
  });

  test('POST /account/delete: another account under the name cannot start it, also when the first read of the name fails', async () => {
    const DB = fakeD1(SCHEMA);
    const env = { DB, PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'.repeat(32) };
    DB.raw.query("INSERT INTO people (login, github_id) VALUES ('ann', 7)").run();
    DB.raw.query('INSERT INTO sites (id, login, html, created) VALUES (?, ?, ?, ?)').run('s1', 'ann', '<p>', new Date().toISOString());
    const cookie = (await makeSession(env, 'ann', Date.now(), 7, 8)).split(';')[0];
    const post = (db) => handle(new Request(`${ORIGIN}/account/delete`, { method: 'POST', headers: { cookie, origin: ORIGIN } }), { ...env, DB: db }, {});
    expect((await post(DB)).status).toBe(401);
    let reads = 0;
    const flaky = { ...DB, prepare: (sql) => {
      if (sql.includes('FROM people') && ++reads === 1) return { bind: () => ({ first: async () => { throw new Error('D1 is down'); } }) };
      return DB.prepare(sql);
    } };
    expect((await post(flaky)).status).toBe(401);
    expect(DB.raw.query('SELECT COUNT(*) AS n FROM sites').get().n).toBe(1);
  });

  test('POST /account/delete: needs a session and the same origin, deletes, and clears the cookies; a guest can use it', async () => {
    const DB = fakeD1(SCHEMA);
    const env = { DB, PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's'.repeat(32), FLEET_URL: 'https://fleet.test' };
    const post = (cookie, headers = { origin: ORIGIN }) => handle(new Request(`${ORIGIN}/account/delete`, { method: 'POST', headers: { cookie, ...headers } }), env, { fetchImpl: async () => new Response('{}') });
    const guest = 'anon-0123456789abcdef';
    const cookie = (await makeSession(env, guest)).split(';')[0];
    DB.raw.query('INSERT INTO sites (id, login, html, created) VALUES (?, ?, ?, ?)').run('s1', guest, '<p>', new Date().toISOString());
    expect((await post('')).status).toBe(401);
    expect((await post(cookie, { origin: 'https://evil.test' })).status).toBe(403);
    expect(DB.raw.query('SELECT COUNT(*) AS n FROM sites').get().n).toBe(1);
    const res = await post(cookie);
    expect(res.status).toBe(200);
    expect((await res.json()).deleted.sites).toBe(1);
    expect(DB.raw.query('SELECT COUNT(*) AS n FROM sites').get().n).toBe(0);
    expect(res.headers.getSetCookie().join('\n')).toMatch(/__Host-chat_sess=; .*Max-Age=0/);
  });
});

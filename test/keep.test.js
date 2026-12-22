import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cleanExpired, handle, publishSite, SITES_PER_LOGIN } from '../src/index.js';
import { KEEP_PER_LOGIN, keepSite } from '../src/keep.js';
import { makeSession } from '../src/session.js';
import { keepPage, keptPage, pageIdOf } from '../web/src/keep.js';
import { fakeD1 } from './d1.js';

const SCHEMA = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
const ORIGIN = 'https://chat.test';
const GUEST = 'anon-21191230bf4f6e4a';
const DAY = 86400_000;
const env = () => ({ DB: fakeD1(SCHEMA), PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 's' });
const make = async (e, login, text = 'hi') => pageIdOf((await publishSite(e, login, `<html><body>${text}</body></html>`, ORIGIN)).url);
const age = (e, id, days) => e.DB.raw.query('UPDATE sites SET created = ? WHERE id = ?').run(new Date(Date.now() - days * DAY).toISOString(), id);
const visit = async (e, id) => (await handle(new Request(`${ORIGIN}/s/${id}`), e, {})).status;
const press = async (e, login, body, headers = {}) => handle(new Request(`${ORIGIN}/api/keep`, { method: 'POST', headers: { ...(login ? { cookie: (await makeSession(e, login)).split(';')[0] } : {}), origin: ORIGIN, 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }), e, {});

describe('Keep this page', () => {
  test('a guest keeps a page with no account: it outlives 7 days and the hourly clean-up, for 90 days', async () => {
    const e = env();
    const id = await make(e, GUEST);
    const res = await press(e, GUEST, { id });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ ok: true, kept: true });
    expect(Math.round((Date.parse(body.until) - Date.now()) / DAY)).toBe(90);
    age(e, id, 30);
    await cleanExpired(e);
    expect(await visit(e, id)).toBe(200);
    await cleanExpired(e, Date.now() + 91 * DAY);
    expect(await visit(e, id)).toBe(404);
    expect(e.DB.raw.query('SELECT count(*) AS n FROM kept_sites').get().n).toBe(0);
  });

  test('a signed-in person keeps a page with no end date', async () => {
    const e = env();
    const id = await make(e, 'octo');
    expect(await (await press(e, 'octo', { id })).json()).toEqual({ ok: true, kept: true, until: null });
    age(e, id, 900);
    await cleanExpired(e, Date.now() + 3650 * DAY);
    expect(await visit(e, id)).toBe(200);
  });

  test('a page nobody kept still goes after 7 days', async () => {
    const e = env();
    const [kept, not] = [await make(e, 'octo', 'a'), await make(e, 'octo', 'b')];
    await press(e, 'octo', { id: kept });
    age(e, kept, 8); age(e, not, 8);
    expect(await visit(e, not)).toBe(404);
    expect((await cleanExpired(e)).sites).toBe(1);
    expect(await visit(e, kept)).toBe(200);
  });

  test("another person, a visitor with no session or another site cannot keep someone's page", async () => {
    const e = env();
    const id = await make(e, 'octo');
    expect((await press(e, 'mallory', { id })).status).toBe(404);
    expect((await press(e, GUEST, { id })).status).toBe(404);
    // No session: a guest's first press makes one, but it owns no page, so it is refused and no cookie is set.
    const nobody = await press(e, null, { id });
    expect(nobody.status).toBe(404);
    expect(nobody.headers.get('set-cookie')).toBeNull();
    expect((await press(e, 'octo', { id }, { origin: 'https://evil.test' })).status).toBe(403);
    expect((await press(e, 'octo', { id: 'shop-1' })).status).toBe(400);
    await press(e, 'octo', { id });
    await press(e, 'mallory', { id, on: false });
    age(e, id, 30);
    expect(await visit(e, id)).toBe(200);
  });

  test('new pages never push a kept one out, and kept ones do not use up the newest 5', async () => {
    const e = env();
    const id = await make(e, 'octo', 'first');
    age(e, id, 1);
    await press(e, 'octo', { id });
    for (let i = 0; i < SITES_PER_LOGIN + 2; i++) await make(e, 'octo', String(i));
    expect(await visit(e, id)).toBe(200);
    expect(e.DB.raw.query('SELECT count(*) AS n FROM sites').get().n).toBe(SITES_PER_LOGIN + 1);
  });

  test('at most 5 are kept; pressing twice is one; stopping frees a place and leaves the link up 7 more days', async () => {
    const e = env();
    const ids = [];
    for (let i = 0; i < KEEP_PER_LOGIN; i++) { ids.push(await make(e, 'octo', String(i))); await keepSite(e, 'octo', ids[i]); }
    expect((await keepSite(e, 'octo', ids[0])).status).toBe(200);
    const extra = await make(e, 'octo', 'extra');
    const full = await press(e, 'octo', { id: extra });
    expect(full.status).toBe(409);
    expect((await full.json()).error).toBe('You already keep 5 pages. Stop keeping one first.');
    expect((await keepSite(e, 'octo', ids[0], false)).kept).toBe(false);
    expect((await keepSite(e, 'octo', extra)).kept).toBe(true);
    age(e, ids[0], 30);
    expect(await visit(e, ids[0])).toBe(200);
    await cleanExpired(e, Date.now() + 8 * DAY);
    expect(await visit(e, ids[0])).toBe(404);
  });
});

describe('the button', () => {
  const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) }; };
  const id = 'a'.repeat(16);
  const reply = (status, body) => async () => Response.json(body, { status });

  test('remembers a kept page in this browser until it ends or is let go', async () => {
    const s = store();
    expect(keptPage(id, s)).toBeNull();
    expect(await keepPage(id, true, { store: s, fetchImpl: reply(200, { ok: true, kept: true, until: null }) })).toEqual({ ok: true, kept: true, until: null });
    expect(keptPage(id, s)).toEqual({ until: null });
    await keepPage(id, true, { store: s, fetchImpl: reply(200, { ok: true, kept: true, until: '2026-01-01T00:00:00.000Z' }) });
    expect(keptPage(id, s, Date.parse('2025-12-01'))).toEqual({ until: '2026-01-01T00:00:00.000Z' });
    expect(keptPage(id, s, Date.parse('2026-02-01'))).toBeNull();
    await keepPage(id, false, { store: s, fetchImpl: reply(200, { ok: true, kept: false, until: 'x' }) });
    expect(keptPage(id, s)).toBeNull();
  });

  test('says what went wrong and never claims a page was kept when it was not', async () => {
    const s = store();
    expect((await keepPage(id, true, { store: s, fetchImpl: reply(409, { error: 'full' }) })).error).toBe('full');
    expect((await keepPage(id, true, { store: s, fetchImpl: async () => { throw new Error('offline'); } })).error).toBe('The page could not be kept. Try again.');
    expect(keptPage(id, s)).toBeNull();
  });

  test('only a page link has an id', () => {
    expect(pageIdOf(`https://chat.flisk.si/s/${id}`)).toBe(id);
    for (const u of [`https://chat.flisk.si/shop/${id}`, 'https://chat.flisk.si/s/../x', 'no']) expect(pageIdOf(u)).toBe('');
  });
});

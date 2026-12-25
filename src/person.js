// How chat answers account.flisk.si when a person downloads or deletes their data (flisk-sh/connectors ADR 0136). The rules of the
// two calls are in person-data.js, which is shared. This file says what chat keeps, and in which order it goes.
// It is stricter than "Delete my data" in chat (forget.js): a computer that cannot be stopped stops the whole deletion.
import { fleetClient } from './fleet.js';
import { deleteRows } from './forget.js';
import { open } from './keys.js';
import { claimRows } from './people.js';
import { personData } from './person-data.js';
import * as jwt from './service-jwt.js';

const BACKUP_DAYS = 30;
const STOPS_PER_CALL = 30; // Cloudflare allows 50 outgoing calls a request; account asks again for the rest
const REVOKE_TIMEOUT_MS = 8000;
const GONE = 'Chat deleted its copy.';
const THERE = `${GONE} Only you can end the key itself, in your account there.`;

const dayOf = (seconds) => new Date(seconds * 1000).toISOString().slice(0, 10);

// The names this GitHub account has rows under: more than one after a new name.
async function namesOf({ env, fetchImpl }, person) {
  await claimRows(env, person, fetchImpl);
  const { results } = await env.DB.prepare('SELECT login FROM people WHERE github_id = ? ORDER BY login').bind(person.githubId).all();
  return results.map((r) => r.login);
}

async function read(ctx, person) {
  const names = await namesOf(ctx, person);
  const all = async (sql) => (await Promise.all(names.map((name) => ctx.env.DB.prepare(sql).bind(name).all()))).flatMap((r) => r.results);
  const [sites, videos, drawings, images, photos, pods, days, repos, reviews, limits, ai, github, linear, grants] = await Promise.all([
    all("SELECT s.id, s.created, k.until AS kept_until FROM sites s LEFT JOIN kept_sites k ON k.id = s.id WHERE s.login = ? ORDER BY s.created"),
    all('SELECT id, title, created FROM videos WHERE login = ? AND part = (SELECT MIN(part) FROM videos v WHERE v.id = videos.id) ORDER BY created'),
    all('SELECT id, name, MIN(created) AS created FROM drawings WHERE login = ? GROUP BY id, name ORDER BY created, name'),
    all('SELECT id, type, prompt, created FROM images WHERE login = ? ORDER BY created'),
    all('SELECT day, n FROM site_photos WHERE login = ? ORDER BY day'),
    all('SELECT id, url, created, until FROM pods WHERE login = ? ORDER BY created'),
    all('SELECT day FROM user_days WHERE login = ? ORDER BY day'),
    all('SELECT repo, updated FROM auto_repos WHERE login = ? ORDER BY repo'),
    all('SELECT created, repo, pr, auto, status, ai, verdict, error, ms, finished FROM review_runs WHERE sender = ? ORDER BY created'),
    all('SELECT day, scope, n FROM limits WHERE id = ? ORDER BY day, scope'),
    all('SELECT ai, model, updated FROM ai_settings WHERE login = ?'),
    all('SELECT scope, updated FROM github_tokens WHERE login = ?'),
    all('SELECT updated FROM linear_tokens WHERE login = ?'),
    all('SELECT connector, updated FROM connector_grants WHERE login = ? ORDER BY connector'),
  ]);
  const link = (kind, id, end = '') => `${ctx.origin}/${kind}/${id}${end}`;
  return {
    pages: sites.map(({ id, ...s }) => ({ link: link('s', id), ...s })),
    videos: videos.map(({ id, ...v }) => ({ link: link('v', id, '.mp4'), ...v })),
    drawings: drawings.map(({ id, name, ...d }) => ({ link: link('d', id, `/${name}`), ...d })),
    pictures: images.map(({ id, type, ...i }) => ({ link: link('i', id, `.${type === 'jpeg' ? 'jpg' : type}`), ...i })),
    photos_drawn_per_day: photos,
    computers: pods.map((p) => ({ ...p, id: String(p.id).split('~')[0] })), // what follows "~" can be a token
    days_you_used_chat: days.map((d) => d.day),
    automatic_reviews: repos,
    reviews,
    allowance_used: limits,
    ai_for_reviews: ai,
    saved_access: [...github.map((g) => ({ to: 'GitHub', ...g })), ...linear.map((l) => ({ to: 'Linear', ...l })), ...grants.map(({ connector, updated }) => ({ to: connector, updated }))],
    not_in_this_file: ['The keys and access you gave to chat.', 'The pages, pictures, drawings and videos themselves: open each link to save it.', 'Your chats. They are only in your browser.'],
  };
}

// GitHub and Linear take back the access chat got. Their answer never stops a deletion: the person is told instead.
async function takeBack({ env, fetchImpl }, name) {
  const { DB: db, KEY_SECRET: secret } = env;
  const unseal = async (table) => {
    const row = await db.prepare(`SELECT token_enc FROM ${table} WHERE login = ?`).bind(name).first();
    return row ? (await open(secret, row.token_enc).catch(() => null)) || '?' : null; // '?': there, but not readable
  };
  const send = (url, init) => fetchImpl(url, { ...init, redirect: 'manual', signal: AbortSignal.timeout(REVOKE_TIMEOUT_MS) }).then((r) => r.status, () => 0);
  const stays = [];

  const github = await unseal('github_tokens');
  if (github) {
    const status = github !== '?' && env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? await send(`https://api.github.com/applications/${env.GITHUB_CLIENT_ID}/token`, {
      method: 'DELETE', body: JSON.stringify({ access_token: github }),
      headers: { authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'flisk-chat' },
    }) : 0;
    if (status !== 204 && status !== 404) stays.push({ what: "Chat's access to your GitHub account", why: `${GONE} To end the access itself, remove Flisk in your GitHub settings, under Applications.`, until: null });
  }
  const linear = await unseal('linear_tokens');
  if (linear?.startsWith('oauth:')) {
    const status = await send('https://api.linear.app/oauth/revoke', { method: 'POST', body: new URLSearchParams({ token: linear.slice(6) }), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'flisk-chat' } });
    if (status !== 200) stays.push({ what: "Chat's access to your Linear account", why: `${GONE} To end the access itself, remove Flisk in your Linear settings.`, until: null });
  } else if (linear) stays.push({ what: 'Your Linear key', why: THERE, until: null });

  for (const { ai } of (await db.prepare('SELECT ai FROM ai_settings WHERE login = ?').bind(name).all()).results) stays.push({ what: `Your key for ${ai}`, why: THERE, until: null });
  for (const { connector } of (await db.prepare('SELECT connector FROM connector_grants WHERE login = ?').bind(name).all()).results) stays.push({ what: `Chat's access to ${connector}`, why: `${GONE} To end the access itself, remove Flisk in your account there.`, until: null });
  return stays;
}

async function remove(ctx, person, seconds) {
  const { env, fetchImpl } = ctx;
  const names = await namesOf(ctx, person);

  // 1. Stop the computers. If one cannot be stopped, nothing is deleted.
  const { results: pods } = await env.DB.prepare('SELECT id, login FROM pods WHERE login IN (SELECT login FROM people WHERE github_id = ?) ORDER BY created LIMIT ?').bind(person.githubId, STOPS_PER_CALL).all();
  const stopped = await Promise.all(pods.map(async (pod) => {
    const r = await fleetClient(env, pod.login, fetchImpl, { githubId: person.githubId }).stop(pod.id);
    return !r.error || r.status === 404 || r.status === 410; // the last two: it is gone already
  }));
  if (stopped.includes(false)) throw new Error('a computer could not be stopped');
  if (pods.length === STOPS_PER_CALL) {
    await env.DB.batch(pods.map((pod) => env.DB.prepare('DELETE FROM pods WHERE id = ?').bind(pod.id)));
    return { status: 'in_progress', stays: [] };
  }

  // 2, 3 and 4 of ADR 0136: access elsewhere, then the rows. A page, picture or video is a row, so it goes offline with it.
  const stays = (await Promise.all(names.map((name) => takeBack(ctx, name)))).flat();
  for (const name of names) await deleteRows(env, name);
  return {
    status: 'completed',
    stays: [
      ...stays,
      { what: 'Your chats, in your browser', why: "Chat's server never had them. Clear this site's data in your browser.", until: null },
      { what: "Copies in our provider's backups", why: 'They cannot be deleted one by one. They expire by themselves.', until: dayOf(seconds + BACKUP_DAYS * 86400) },
    ],
  };
}

// Used tokens and the people deleted in the last hour, in the table of daily counters, which is emptied after two days.
async function firstUse(db, { jti, exp }) {
  const r = await db.prepare("INSERT OR IGNORE INTO limits (day, scope, id, n) VALUES (?, 'person-token', ?, 1)").bind(dayOf(exp), jti).run();
  return r.meta.changes === 1;
}
const recent = async (db, seconds) => (await db.prepare("SELECT COUNT(DISTINCT id) AS n FROM limits WHERE scope = 'person-delete' AND n > ? AND day >= ?").bind(seconds - 3600, dayOf(seconds - 3600)).first()).n;
async function countDelete(db, { githubId }, seconds) {
  await db.prepare("INSERT INTO limits (day, scope, id, n) VALUES (?, 'person-delete', ?, ?) ON CONFLICT(day, scope, id) DO UPDATE SET n = excluded.n").bind(dayOf(seconds), String(githubId), seconds).run();
  return recent(db, seconds);
}

// GET /fs1/check, where flisk-sh/secrets tests a new key of account before account gets it.
async function checkKey(request, env, origin, now) {
  const callers = jwt.callersWithKeys({ account: { actions: ['check'], why: ['cleanup'] } }, env);
  const good = await (async () => jwt.verifyServiceJwt(jwt.serviceJwtOf(request), { callers, aud: origin, action: 'check', now }))().then(() => true, (err) => {
    if (err instanceof jwt.ServiceJwtError) return false;
    throw err;
  });
  return new Response(null, { status: good ? 204 : 401, headers: { 'cache-control': 'no-store' } });
}

/** The answer to /person-data and /fs1/check, or null for every other path. */
export function personRoutes(request, env, { origin, fetchImpl, now }) {
  const seconds = Math.floor(now / 1000);
  if (request.method === 'GET' && new URL(request.url).pathname === '/fs1/check') return checkKey(request, env, origin, seconds);
  const ctx = { env, origin, fetchImpl };
  return personData(request, {
    jwt, env, now, service: 'chat', origin,
    read: (person) => read(ctx, person),
    remove: (person) => remove(ctx, person, seconds),
    firstUse: (used) => firstUse(env.DB, used),
    countDelete: (person) => countDelete(env.DB, person, seconds),
    recent: () => recent(env.DB, seconds),
  });
}

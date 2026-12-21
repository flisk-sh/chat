// "Keep this page": the person who made a published page (/s/<id>) presses one button and its link outlives the 7 days.
// The session cookie that made the page is the proof of who may keep it, so a guest needs no account. A guest's page is kept
// as long as the guest cookie can live (ANON_DAYS); a signed-in person's page has no end date.
import { ANON_DAYS, isAnon } from './session.js';

export const KEEP_PER_LOGIN = 5;
export const FOREVER = '9999-12-31T00:00:00.000Z';
const DAY = 86400_000;
const GRACE_DAYS = 7; // a page someone stops keeping stays up this long, so a wrong click can be taken back

export async function keepSite(env, login, id, on = true, now = Date.now()) {
  if (!/^[a-f0-9]{16}$/.test(String(id || ''))) return { status: 400, error: 'not allowed' };
  const own = await env.DB.prepare('SELECT created FROM sites WHERE id = ? AND login = ?').bind(id, login).first();
  if (!own) return { status: 404, error: 'Only the browser or account that made this page can keep it.' };
  if (!on) {
    const until = new Date(now + GRACE_DAYS * DAY).toISOString();
    await env.DB.prepare('UPDATE kept_sites SET until = ?, active = 0 WHERE id = ? AND login = ?').bind(until, id, login).run();
    return { status: 200, kept: false, until };
  }
  const until = isAnon(login) ? new Date(now + ANON_DAYS * DAY).toISOString() : FOREVER;
  // One statement checks the cap and writes, so two clicks at once cannot both take the last place.
  const r = await env.DB.prepare(`INSERT INTO kept_sites (id, login, until, active)
    SELECT ?, ?, ?, 1 WHERE (SELECT count(*) FROM kept_sites WHERE login = ? AND active = 1 AND until > ? AND id <> ?) < ?
    ON CONFLICT (id) DO UPDATE SET until = excluded.until, active = 1`).bind(id, login, until, login, new Date(now).toISOString(), id, KEEP_PER_LOGIN).run();
  if (!r?.meta?.changes) return { status: 409, error: 'You already keep 5 pages. Stop keeping one first.' };
  return { status: 200, kept: true, until: until === FOREVER ? null : until };
}

// Whether a page past its 7 days is still up. Read only for old pages, so a normal visit costs no extra query.
export const isKept = async (env, id, now = Date.now()) => !!(await env.DB.prepare('SELECT 1 AS yes FROM kept_sites WHERE id = ? AND until > ?').bind(id, new Date(now).toISOString()).first());

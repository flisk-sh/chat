// "Delete everything stored under my login" (docs/adr/0005). One list, so a new table cannot be forgotten: test/forget.test.js
// reads schema.sql and fails when a table with a `login` column is not named here.
import { fleetClient } from './fleet.js';
import { clearSession, forgetAllSessionCookies } from './session.js';

// [table, the column that holds the person's login]. Everything a login owns, one entry per table.
export const PERSONAL_TABLES = [
  ['sites', 'login'],
  ['kept_sites', 'login'],
  ['site_photos', 'login'], // the row for everybody (login '*') is not theirs and stays
  ['videos', 'login'],
  ['images', 'login'],
  ['ai_settings', 'login'],
  ['auto_repos', 'login'],
  ['pods', 'login'],
  ['github_tokens', 'login'],
  ['linear_tokens', 'login'],
  ['connector_grants', 'login'],
  ['user_days', 'login'],
  // Not named login, but it is theirs: the daily counters are keyed by the login (a guest's by a hash of the address, which is not).
  ['limits', 'id'],
  ['review_runs', 'sender'],
  // Last on purpose: if a delete above fails, the name still knows whose rows are left, and a reused mark stays with them.
  ['people', 'login'],
];

// Stops the computers first (they run on the person's own fleet account), then deletes every row. Returns the rows deleted per table.
export async function forgetEverything(env, login, fetchImpl = fetch, githubId = null) {
  const who = String(login || '');
  const counts = {};
  if (!env?.DB || !who) return counts;
  const { results = [] } = await env.DB.prepare('SELECT id FROM pods WHERE login = ?').bind(who).all().catch(() => ({ results: [] }));
  // A computer that cannot be stopped now ends by itself within hours (its own time limit at fleet); the row goes either way.
  const fleet = fleetClient(env, who, fetchImpl, { githubId });
  await Promise.all(results.map(async (p) => {
    const s = await fleet.stop(p.id).catch(() => null);
    // 404 and 410: it is gone already. Only the status is logged: fleet's own words could name the person or the computer.
    if (!s || (s.error && s.status !== 404 && s.status !== 410)) console.error('forget: a computer was not stopped, status', s?.status ?? 'none');
  }));
  for (const [table, col] of PERSONAL_TABLES) {
    const r = await env.DB.prepare(`DELETE FROM ${table} WHERE ${col} = ?`).bind(who).run();
    counts[table] = r?.meta?.changes ?? 0;
  }
  return counts;
}

// The cookies to clear with it: the session, and the guest cookie it replaced.
export const forgetCookies = () => [clearSession(), ...forgetAllSessionCookies()];

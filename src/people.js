// Who a GitHub login name is, by GitHub's number (connectors ADR 0136). Every table is keyed by login, and a name can pass to
// someone else, so `people` holds the number each name belonged to. One table, not a column in nine: the number is a fact about
// the name, so it is written once and read by primary key.
//
//   no row, or github_id NULL   not known: chat behaves as before
//   github_id                   only that account owns the rows under this name
//   reused = 1                  the name already had rows before today's account existed: the number stays empty for good

// Every table with rows of a person, and the column that says how old a row is.
const DATED = [['sites', 'created'], ['videos', 'created'], ['drawings', 'created'], ['images', 'created'], ['pods', 'created'], ['user_days', 'day'], ['ai_settings', 'updated'], ['github_tokens', 'updated'], ['linear_tokens', 'updated'], ['connector_grants', 'updated']];
const BATCH = 5; // about 20 D1 queries a run; the free plan allows 50 a call, shared with the other hourly jobs

const personOf = (env, login) => env.DB.prepare('SELECT github_id, reused FROM people WHERE login = ?').bind(login).first();

// False only when this name is known to belong to another account. No id (an old cookie, a guest) or no database: true.
// strict: a failed read throws instead of passing, for what cannot be undone.
export async function ownsName(env, login, id, { strict = false } = {}) {
  if (!id || !env.DB) return true;
  const person = await personOf(env, login).catch((e) => {
    if (strict) throw e;
    return null;
  });
  return !person?.github_id || person.github_id === id;
}

// Writes only into an empty place: a number that is there, and a reused mark, never change.
const save = (env, login, id, reused = 0) => env.DB.prepare('INSERT INTO people (login, github_id, reused) VALUES (?, ?, ?) ON CONFLICT(login) DO UPDATE SET github_id = excluded.github_id, reused = excluded.reused WHERE people.github_id IS NULL AND people.reused = 0').bind(login, id, reused).run();

// D1 refuses a UNION of more than five tables, so the nine are asked in two queries.
const ROWS = [DATED.slice(0, 5), DATED.slice(5)].map((part) => part.map(([table, col]) => `SELECT login, ${col} AS at FROM ${table}`).join(' UNION ALL '));

async function oldestRow(env, login) {
  const firsts = await Promise.all(ROWS.map((rows) => env.DB.prepare(`SELECT MIN(at) AS at FROM (${rows}) WHERE login = ?`).bind(login).first()));
  return firsts.map((r) => r?.at).filter(Boolean).reduce((a, b) => (a && a <= b ? a : b), null); // ISO times sort as text
}

// Names with rows and no row in `people` yet, at most `limit`.
async function namesToFill(env, limit) {
  const found = await Promise.all(ROWS.map((rows) => env.DB.prepare(`SELECT DISTINCT login FROM (${rows}) WHERE login <> '*' AND login NOT LIKE 'anon-%' AND login NOT IN (SELECT login FROM people) LIMIT ?`).bind(limit).all()));
  return [...new Set(found.flatMap((r) => (r.results || []).map((row) => row.login)))].slice(0, limit);
}

// GitHub's public record of a name: { user }, { gone: true } when nobody has it, or { later: true } to ask another time.
// The OAuth app's id and secret, where set, give the higher rate limit.
async function lookUp(env, login, fetchImpl) {
  const auth = env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET ? { authorization: `Basic ${btoa(`${env.GITHUB_CLIENT_ID}:${env.GITHUB_CLIENT_SECRET}`)}` } : {};
  try {
    const res = await fetchImpl(`https://api.github.com/users/${encodeURIComponent(login)}`, { headers: { 'user-agent': 'flisk-chat', accept: 'application/vnd.github+json', ...auth } });
    if (res.status === 404) return { gone: true };
    const user = res.ok ? await res.json() : null;
    return Number.isSafeInteger(user?.id) && Date.parse(user.created_at) ? { user } : { later: true };
  } catch {
    return { later: true };
  }
}

// An account made on a later day than the oldest row cannot have made it. Days, because user_days keeps no time.
const madeAfter = (user, oldest) => user.created_at.slice(0, 10) > oldest.slice(0, 10);

async function record(env, login, user, oldest) {
  if (!madeAfter(user, oldest)) return save(env, login, user.id);
  console.log('people: a name was reused, its id stays empty');
  return save(env, login, null, 1);
}

// At sign-in: keeps the number where the place is empty, and answers whether this person may sign in under this name.
// Call it before anything is saved for them. A name with rows is checked against the account's age first, once.
export async function claimName(env, login, id, fetchImpl = fetch) {
  if (!id || !env.DB) return true;
  try {
    const person = await personOf(env, login);
    if (!person?.github_id && !person?.reused) {
      const oldest = await oldestRow(env, login);
      if (!oldest) await save(env, login, id);
      else {
        const { user } = await lookUp(env, login, fetchImpl);
        if (user?.id === id) await record(env, login, user, oldest);
      }
    }
  } catch (e) {
    console.log('people: not saved', String(e?.message || e).slice(0, 200));
  }
  return ownsName(env, login, id);
}

// Before account.flisk.si downloads or deletes a person's data (person.js): their name gets its number when it has rows and none yet.
// When GitHub does not say the rows are theirs, it throws: "that is all" would not be true.
export async function claimRows(env, { login, githubId }, fetchImpl) {
  const extra = await env.DB.prepare('SELECT MIN(at) AS at FROM (SELECT updated AS at FROM auto_repos WHERE login = ?1 UNION ALL SELECT created AS at FROM review_runs WHERE sender = ?1)').bind(login).first();
  const oldest = [await oldestRow(env, login), extra?.at].filter(Boolean).sort((a, b) => a.localeCompare(b))[0];
  const person = await personOf(env, login);
  if (person?.github_id || !oldest) return;
  if (!person?.reused) {
    const { user } = await lookUp(env, login, fetchImpl);
    if (user?.id === githubId) await record(env, login, user, oldest);
  }
  if ((await personOf(env, login))?.github_id !== githubId) throw new Error('some rows have no GitHub id yet');
}

// Hourly cron: fills the number for rows made before chat kept it, a few names a run. A name that was looked at has a row,
// so it is never asked about twice; once every name has one this only reads.
export async function fillPeople(env, fetchImpl = fetch, limit = BATCH) {
  if (!env?.DB) return { filled: 0 };
  let filled = 0;
  for (const login of await namesToFill(env, limit)) {
    const { user, gone } = await lookUp(env, login, fetchImpl);
    if (user) await record(env, login, user, (await oldestRow(env, login)) || user.created_at);
    else if (gone) await save(env, login, null);
    else break;
    filled++;
  }
  return { filled };
}

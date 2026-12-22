// A small stand-in for Cloudflare D1 over bun:sqlite, for tests and the local dev server.
import { Database } from 'bun:sqlite';

export function fakeD1(schema) {
  const db = new Database(':memory:');
  db.exec(schema);
  const stmt = (sql, params = []) => ({
    bind: (...p) => stmt(sql, p),
    first: async () => db.query(sql).get(...params) ?? null,
    all: async () => ({ results: db.query(sql).all(...params) }),
    run: async () => {
      const r = db.query(sql).run(...params);
      return { meta: { changes: r.changes, last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  // Cloudflare allows five SELECTs in one UNION (SQLITE_LIMIT_COMPOUND_SELECT in workerd); plain SQLite allows 500.
  const prepare = (sql) => {
    if ((sql.match(/\b(UNION|INTERSECT|EXCEPT)\b/gi) || []).length > 4) throw new Error('D1_ERROR: too many terms in compound SELECT: SQLITE_ERROR');
    return stmt(sql);
  };
  return { prepare, batch: async (list) => Promise.all(list.map((s) => s.run())), raw: db };
}

// Drawings of a house (src/house.js): a few files per task, kept in D1 as base64 parts and served at /d/<16 hex>/<file name>.
// Same shelf as videos: no new Cloudflare product. The link is unguessable (64 random bits), the names and content types are a
// fixed list, nothing is served as a page, the set lasts DRAWING_DAYS and goes with "Delete my data".

export const DRAWING_DAYS = 7;
export const DRAWINGS_PER_LOGIN = 3; // sets; the oldest are dropped
export const DRAWING_PART_CHARS = 180_000; // base64 characters per D1 row and per read from the computer (fleet reads at most 256 KB a call; a multiple of 4)
export const DRAWING_FILE_BYTES = 2_000_000;

// The only names a set can hold. [content type, how the browser handles it]. Nothing here is HTML, SVG or script.
export const DRAWING_FILES = {
  'plan.png': ['image/png', 'inline'],
  'plan.pdf': ['application/pdf', 'inline'],
  'view-1.png': ['image/png', 'inline'],
  'view-2.png': ['image/png', 'inline'],
  'view-3.png': ['image/png', 'inline'],
  'view-4.png': ['image/png', 'inline'],
  'exploded.png': ['image/png', 'inline'],
  'model.ifc': ['application/octet-stream', 'attachment'],
  'project.FCStd': ['application/octet-stream', 'attachment'],
  'house-report.json': ['application/json', 'attachment'],
  'report.json': ['application/json', 'attachment'],
};
export const DRAWING_ORDER = Object.keys(DRAWING_FILES);
export const DRAWING_PATH = /^\/d\/([a-f0-9]{16})\/([A-Za-z0-9.-]{1,40})$/;

const hex = (n) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, '0')).join('');
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

// files: [{ name, size, parts: [base64 text, ...] }]. Returns { base } (the link is base + name) or { error }.
export async function saveDrawings(env, login, files, origin) {
  const list = (Array.isArray(files) ? files : []).filter((f) => Object.hasOwn(DRAWING_FILES, f?.name) && Array.isArray(f.parts) && f.parts.length && f.size <= DRAWING_FILE_BYTES);
  if (!list.length) return { error: 'there is nothing to keep' };
  if (!env?.DB) return { error: 'drawings are not set up here' };
  const id = hex(8);
  const created = new Date().toISOString();
  const rows = list.flatMap((f) => f.parts.map((data, part) => env.DB.prepare('INSERT INTO drawings (id, name, part, login, data, created) VALUES (?, ?, ?, ?, ?, ?)').bind(id, f.name, part, login, data, created)));
  await env.DB.batch(rows);
  await env.DB.prepare('DELETE FROM drawings WHERE login = ? AND id NOT IN (SELECT id FROM drawings WHERE login = ? GROUP BY id ORDER BY MAX(created) DESC LIMIT ?)').bind(login, login, DRAWINGS_PER_LOGIN).run();
  return { base: `${String(env.APP_ORIGIN || origin).replace(/\/$/, '')}/d/${id}/` };
}

const noStore = (status) => new Response('Not found', { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });

// GET or HEAD /d/<id>/<name>. A name outside the list, a set that never existed and one that expired answer the same 404.
export async function drawingResponse(env, id, name, request, nowMs = Date.now()) {
  if (!Object.hasOwn(DRAWING_FILES, name) || !env?.DB) return noStore(404);
  const { results = [] } = await env.DB.prepare('SELECT data, created FROM drawings WHERE id = ? AND name = ? ORDER BY part').bind(id, name).all().catch(() => ({ results: [] }));
  if (!results.length || nowMs - Date.parse(results[0].created) > DRAWING_DAYS * 86400_000) return noStore(404);
  const [type, how] = DRAWING_FILES[name];
  const headers = {
    'content-type': type,
    'content-disposition': `${how}; filename="${name}"`,
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'", // not "sandbox": Chrome will not show a PDF under it
    'cache-control': 'private, max-age=3600',
    'x-robots-tag': 'noindex, nofollow',
    'x-ai-generated': 'true',
  };
  const chunks = results.map((r) => unb64(r.data));
  const size = chunks.reduce((n, c) => n + c.length, 0);
  if (request.method === 'HEAD') return new Response(null, { headers: { ...headers, 'content-length': String(size) } });
  const all = new Uint8Array(size);
  let o = 0;
  for (const c of chunks) {
    all.set(c, o);
    o += c.length;
  }
  return new Response(all, { headers: { ...headers, 'content-length': String(size) } });
}

// The "Keep this page" button under a published page. Free of React, so it can be tested directly.
// What was kept is remembered in this browser, so a chat opened again shows it without a request.
const KEY = globalThis.window?.chatKey?.('chat_kept_pages_v1') || 'chat_kept_pages_v1'; // one list for each account (src/account-tab.js)
const FAILED = 'The page could not be kept. Try again.';

export const pageIdOf = (url) => { try { return /^\/s\/([a-f0-9]{16})$/.exec(new URL(String(url), 'https://chat.flisk.si').pathname)?.[1] || ''; } catch { return ''; } };

const readAll = (store) => { try { const v = JSON.parse(store.getItem(KEY) || '{}'); return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { return {}; } };

// -> null when not kept (or its time is over), else { until: ISO string | null } (null: no end date).
export function keptPage(id, store = globalThis.localStorage, now = Date.now()) {
  const k = readAll(store)[id];
  return k && (k.until === null || Date.parse(k.until) > now) ? { until: k.until } : null;
}

// POST /api/keep. Resolves { ok, kept, until } or { error }. Never throws.
export async function keepPage(id, on, { fetchImpl = fetch, store = globalThis.localStorage } = {}) {
  try {
    const res = await fetchImpl('/api/keep', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, on }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok || !j.ok) return { error: j.error || FAILED };
    const all = readAll(store);
    if (j.kept) all[id] = { until: j.until ?? null }; else delete all[id];
    try { store.setItem(KEY, JSON.stringify(all)); } catch { /* a full or blocked store: the page is kept all the same */ }
    return { ok: true, kept: !!j.kept, until: j.until ?? null };
  } catch { return { error: FAILED }; }
}

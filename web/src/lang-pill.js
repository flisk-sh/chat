// The languages the chat is written in, with the page each one opens. English is "/" and listed first.
import {trimSlashes} from '../../src/trim-slashes.js';
export const LANG_PAGES = [['en', 'English', '/'], ['ja', '日本語', '/ja/'], ['zh', '中文', '/zh/'], ['hi', 'हिन्दी', '/hi/'], ['de', 'Deutsch', '/de/'], ['uk', 'Українська', '/uk/'], ['nl', 'Nederlands', '/nl/'], ['ar', 'العربية', '/ar/'], ['fr', 'Français', '/fr/'], ['es', 'Español', '/es/'], ['da', 'Dansk', '/da/'], ['tr', 'Türkçe', '/tr/']];

// The pill shows a short label: the code for Latin and right-to-left scripts, the native name for Japanese and Chinese.
export const LANG_SHORT = {ja: '日本語', zh: '中文'};

// A path without its trailing slash: '/ja/' and '/ja' are the same page, and the home page is '/'.
export function normPath(p) {
  return trimSlashes(p || '') || '/';
}

// The home page of each language is the only page the server serves in every language. /settings and /reviews exist in English
// only (there is no /ja/settings), so from them a row goes to that language's home page.
const HOME = new Set(LANG_PAGES.map(([, , path]) => normPath(path)));

// Where a row links. On a home page the row keeps the same page (the chat, through its #chat= hash) in that language. The query
// string is dropped on purpose: a submit flag in it must not send a message in the new language. Anything else goes to the home page.
// "/" follows the visitor, so from another language English is asked for by name.
export function langHref(pathname, path, hash, current = 'en') {
  const to = path === '/' && current !== 'en' ? '/?lang=en' : path;
  return HOME.has(normPath(pathname)) ? to + (hash || '') : to;
}

// A row loads a new page. What was open and typed waits in this tab for that page, which takes it once: the chat (none on the first
// screen), the text and the files. Files that do not fit in the tab's storage are left out, so the text always moves.
const MOVE = 'chat_lang_move';
export function keepForLang({chat, text, files = []}, store = globalThis.sessionStorage) {
  const put = (f) => { try { store.setItem(MOVE, JSON.stringify({chat: chat || '', text: text || '', files: f})); return true; } catch { return false; } };
  return put(files) || put([]);
}

export function takeFromLang(store = globalThis.sessionStorage) {
  try {
    const kept = store.getItem(MOVE);
    store.removeItem(MOVE);
    return kept ? JSON.parse(kept) : null;
  } catch { return null; }
}

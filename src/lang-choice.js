// Which language the chat opens in, the same way as every flisk.si site (flisk-sh/.github ADR 0016 and 0017): the address (/ja/ or
// ?lang=ja), then the choice made in a language menu on any of the sites (the cookie flisk_lang), then the browser, then English.
// The visitor's country never decides. No DOM or Node imports: the server and the app both read this file.
export const LANGS = ['en', 'ja', 'zh', 'hi', 'de', 'uk', 'nl', 'ar', 'fr', 'es', 'da', 'tr'];

// The first of our languages the browser asks for, by weight; '' when it names none.
export function browserLang(acceptLanguage) {
  return String(acceptLanguage || '').split(',')
    .map((part) => {
      const [tag, ...params] = part.trim().toLowerCase().split(';');
      const q = params.map((p) => /^\s*q=([\d.]+)\s*$/.exec(p)?.[1]).find(Boolean);
      return { code: tag.split('-')[0], q: q === undefined ? 1 : Number(q) };
    })
    .filter((l) => l.q > 0 && LANGS.includes(l.code))
    .sort((a, b) => b.q - a.q)[0]?.code || '';
}

// `chosen`: somebody asked for this language, here or on another site. Otherwise it is the browser's, and an "English" choice that
// this browser kept before the shared cookie still turns it off (langScript in i18n-script.js).
export function pickLang({ address = '', cookie = '', acceptLanguage = '' } = {}) {
  if (LANGS.includes(address)) return { lang: address, chosen: true };
  // An older cookie of one site comes before the shared one, so the last one counts.
  const kept = [...String(cookie || '').matchAll(/(?:^|;\s*)flisk_lang=([a-z]{2})(?=;|$)/g)].pop()?.[1];
  if (LANGS.includes(kept)) return { lang: kept, chosen: true };
  return { lang: browserLang(acceptLanguage) || 'en', chosen: false };
}

// Only a click in a language menu calls this. It takes the place of a choice kept in this browser before the cookie. It also travels to the page as text, so it uses nothing from this file.
export function keepLang(code, doc = document, at = location) {
  const shared = /(^|\.)flisk\.si$/.test(at.hostname);
  if (shared) doc.cookie = 'flisk_lang=; Path=/; Max-Age=0';
  doc.cookie = 'flisk_lang=' + code + '; Path=/; Max-Age=31536000; SameSite=Lax' + (shared ? '; Domain=.flisk.si' : '') + (at.protocol === 'https:' ? '; Secure' : '');
  try { localStorage.removeItem('chat_lang'); } catch { /* private mode */ }
}

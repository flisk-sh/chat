// The language of a visitor: one order and one choice for every flisk.si site (flisk-sh/.github ADR 0016 and 0017).
import { expect, test } from 'bun:test';
import worker from '../src/worker.js';
import { langScript } from '../src/i18n-script.js';
import { i18nScript } from '../src/i18n.js';
import { browserLang, keepLang, pickLang } from '../src/lang-choice.js';

const get = (path, headers = {}, cf) => {
  const request = new Request(`https://chat.flisk.si${path}`, { headers });
  if (cf) Object.defineProperty(request, 'cf', { value: cf });
  return worker.fetch(request, {}, { waitUntil() {} });
};
const langOf = async (...args) => /<html lang="([a-z]+)"/.exec(await (await get(...args)).text())[1];

test('the browser: the first language by weight that the chat has', () => {
  expect(browserLang('uk,ja;q=0.9,en;q=0.8')).toBe('uk');
  expect(browserLang('en-US,ja;q=0.8')).toBe('en');
  expect(browserLang('pl,ja;q=0.5,uk;q=0.9')).toBe('uk');
  expect(browserLang('zh-Hant-TW')).toBe('zh');
  expect(browserLang('ja;q=0,pl')).toBe('');
  expect(browserLang(undefined)).toBe('');
});

test('the address, then the shared choice, then the browser, then English', () => {
  expect(pickLang({ address: 'ja', cookie: 'flisk_lang=de', acceptLanguage: 'fr' })).toEqual({ lang: 'ja', chosen: true });
  expect(pickLang({ address: 'xx', cookie: 'a=1; flisk_lang=de; b=2', acceptLanguage: 'fr' })).toEqual({ lang: 'de', chosen: true });
  expect(pickLang({ cookie: 'flisk_lang=ko', acceptLanguage: 'fr' })).toEqual({ lang: 'fr', chosen: false }); // Korean is on another site only
  expect(pickLang({ cookie: 'flisk_lang=en; flisk_lang=uk' }).lang).toBe('uk'); // the older one of a single site comes first
  expect(pickLang({ cookie: 'my_flisk_lang=uk' })).toEqual({ lang: 'en', chosen: false });
});

test('/ changes in place, never by country, and says what it depends on', async () => {
  const r = await get('/', { cookie: 'flisk_lang=uk', 'accept-language': 'en' });
  expect([r.status, r.headers.get('vary'), r.headers.get('cache-control')]).toEqual([200, 'Accept-Encoding, Accept-Language, Cookie', 'no-store']);
  const html = await r.text();
  expect(html).toContain('<html lang="uk">');
  expect(html).toContain('<link rel="canonical" href="https://chat.flisk.si/uk/">');
  expect(r.headers.get('set-cookie') || '').not.toContain('flisk_lang');
  expect(await langOf('/?lang=en', { cookie: 'flisk_lang=uk' })).toBe('en');
  expect(await langOf('/ja/', { cookie: 'flisk_lang=uk' })).toBe('ja');
  expect(await langOf('/', {}, { country: 'UA' })).toBe('en');
  expect(await langOf('/', { 'accept-language': 'en' }, { country: 'JP' })).toBe('en');
});

test('a click writes one cookie for all of flisk.si, after the older one of this host is gone', () => {
  const written = [];
  const doc = { set cookie(v) { written.push(v); } };
  keepLang('uk', doc, { hostname: 'chat.flisk.si', protocol: 'https:' });
  expect(written).toEqual(['flisk_lang=; Path=/; Max-Age=0', 'flisk_lang=uk; Path=/; Max-Age=31536000; SameSite=Lax; Domain=.flisk.si; Secure']);
  written.length = 0;
  keepLang('uk', doc, { hostname: 'localhost', protocol: 'http:' });
  expect(written).toEqual(['flisk_lang=uk; Path=/; Max-Age=31536000; SameSite=Lax']);
});

// Runs a page script in a stub browser and clicks its language link.
function run(script, { saved = '', cookie = '', languages = ['en'], pathname = '/' } = {}) {
  const written = [];
  let link, reloaded = false;
  const el = () => (link = { style: {} });
  const root = { removeAttribute: (a) => { delete root[a]; }, dir: 'rtl' };
  const document = { readyState: 'complete', documentElement: root, title: 'page', body: { appendChild() {} }, createElement: el, addEventListener() {},
    querySelector: () => ({ appendChild() {} }), createTreeWalker: () => ({ currentNode: null }), get cookie() { return cookie; }, set cookie(v) { written.push(v); } };
  const window = {}, location = { pathname, hash: '#chat=1', hostname: 'chat.flisk.si', protocol: 'https:', reload: () => { reloaded = true; } };
  new Function('window', 'document', 'navigator', 'localStorage', 'location', 'MutationObserver', script)(window, document, { languages }, { getItem: () => saved, removeItem: () => { saved = ''; } }, location, class { observe() {} });
  link.onclick();
  return { lang: window.__LANG, root, title: document.title, href: link.href, written: written.at(-1), saved, reloaded };
}

test('an "English" picked here before the shared choice counts against the browser, not against a choice', () => {
  const ar = (chosen) => langScript('ar', {}, [], chosen, {}, 'English title');
  expect(run(ar(false))).toMatchObject({ lang: 'ar', title: 'page', root: { dir: 'rtl' } });
  const kept = run(ar(false), { saved: 'en' });
  expect(kept).toMatchObject({ lang: 'en', title: 'English title', root: { lang: 'en' } });
  expect(kept.root.dir).toBeUndefined();
  expect(run(ar(true), { saved: 'en' }).lang).toBe('ar');
});

test('the link in the corner writes the choice and asks for the language by name', () => {
  const at = (pathname) => run(langScript('de', {}, [], true), { pathname });
  expect(at('/de/')).toMatchObject({ href: '/?lang=en#chat=1', written: expect.stringContaining('flisk_lang=en;') });
  expect(at('/settings').href).toBe('/settings?lang=en#chat=1');
  expect(run(langScript('de', {}, [], false), { saved: 'en' })).toMatchObject({ href: '/?lang=de#chat=1', written: expect.stringContaining('flisk_lang=de;') });
});

test('the classic page: the shared choice, an older one, the browser', () => {
  const uk = i18nScript();
  expect(run(uk, { cookie: 'flisk_lang=uk', saved: 'en' })).toMatchObject({ lang: 'uk', saved: '', written: expect.stringContaining('flisk_lang=en;'), reloaded: true });
  expect(run(uk, { cookie: 'flisk_lang=de', saved: 'uk' }).lang).toBe('uk');
  expect(run(uk, { languages: ['de', 'uk-UA', 'en'] }).lang).toBe('uk');
  expect(run(uk, { languages: ['en-US', 'uk'] }).lang).toBe('en');
});

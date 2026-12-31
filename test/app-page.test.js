import { test, expect } from 'bun:test';
import { gzipSync } from 'node:zlib';
import { appAsset, chatPage, appCsp, EARTH_PATH } from '../src/app-page.js';
import { APP_JS, APP_CSS, APP_JS_PATH, APP_CSS_PATH, APP_FONTS, OPENUI_JS_PATH, OPENUI_CSS_PATH } from '../src/app.generated.js';

test('the Astryx page links the app files and hands it the visitor facts', () => {
  const html = chatPage({ login: 'ada', connected: ['upstash'], models: [{ id: 'm' }], theme: 'earth' });
  expect(html).toContain('<div id="root">');
  expect(html).toContain('window.__BOOT__=');
  const boot = JSON.parse(/window\.__BOOT__=(.*?)<\/script>/s.exec(html)[1]);
  expect(boot.login).toBe('ada');
  expect(boot.connected).toEqual(['upstash']);
  // The error reporter (first, so it hears the others), the analytics, the shared Flisk bar and the app itself, from this origin at its hashed name (#351).
  expect(html.match(/<script[^>]+src="[^"]+"/g)).toEqual(['<script src="/api/trace.js"', expect.stringContaining('https://flisk.sh/a.js'), expect.stringContaining('https://flisk.si/assets/bar.js'), expect.stringContaining('https://flisk.si/assets/footer.js'), `<script type="module" src="${APP_JS_PATH}"`, `<script src="${EARTH_PATH}"`]);
  expect(html).toContain(`<link rel="stylesheet" href="${APP_CSS_PATH}">`);
  expect(html).not.toContain(APP_JS.slice(0, 200));
  expect(html).not.toContain(APP_CSS.slice(0, 200));
  expect(html).toContain('--fbar'); // the app sits below the bar
  expect(APP_JS.length).toBeGreaterThan(1000);
  expect(APP_CSS.length).toBeGreaterThan(1000);
});

test('a hostile value cannot close the boot script', () => {
  const html = chatPage({ login: '</script><script>alert(1)</script>' });
  expect(html.match(/<\/script>/g).length).toBe(10); // facts for search engines + error reporter + analytics + bar + footer + account of the tab + boot + app + Earth + bar offset, nothing more
});

test('the page policy allows the app files from this origin and no data: fonts (#351)', () => {
  const csp = appCsp("default-src 'none'; style-src 'unsafe-inline'; font-src https://fonts.gstatic.com https://flisk.si; script-src 'unsafe-inline'");
  expect(csp).toContain("script-src 'self' 'unsafe-inline'");
  expect(csp).toContain("style-src 'self' 'unsafe-inline'");
  expect(csp).toContain("font-src 'self' https://fonts.gstatic.com https://flisk.si");
  expect(csp).not.toContain('data:');
  expect(csp).toContain("default-src 'none'");
});

test('the app files are served at hashed names, kept for a year (#351)', async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  const get = (p, method = 'GET') => worker.fetch(new Request('https://chat.test' + p, { method }), env);
  // Flisk Sans comes from the shared stylesheet (flisk-themes ADR 0001). The bundle carries only the pixel letters of the home page, one file per script (docs/adr/0032).
  expect(Object.keys(APP_FONTS)).toHaveLength(4);
  for (const [p, type, body] of [[APP_JS_PATH, 'text/javascript', APP_JS], [APP_CSS_PATH, 'text/css', APP_CSS]]) {
    expect(p).toMatch(/^\/_app\/app\.[0-9a-f]{12}\.(js|css)$/);
    const r = await get(p);
    expect({ p, status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control'), nosniff: r.headers.get('x-content-type-options') })
      .toEqual({ p, status: 200, type: expect.stringContaining(type), cache: 'public, max-age=31536000, immutable', nosniff: 'nosniff' });
    expect(await r.text()).toBe(body);
  }
  for (const p of Object.keys(APP_FONTS)) {
    const r = await get(p);
    expect({ p, status: r.status, type: r.headers.get('content-type'), cache: r.headers.get('cache-control') }).toEqual({ p, status: 200, type: 'font/woff2', cache: 'public, max-age=31536000, immutable' });
    expect(new TextDecoder().decode((await r.arrayBuffer()).slice(0, 4))).toBe('wOF2');
  }
  expect((await get(APP_JS_PATH, 'HEAD')).status).toBe(200);
  // A page from before a deploy may ask for the previous name: it gets today's file, not kept.
  const old = await get('/_app/app.000000000000.js');
  expect({ status: old.status, cache: old.headers.get('cache-control') }).toEqual({ status: 200, cache: 'no-store' });
  for (const p of ['/_app/font.000000000000.woff2', '/_app/app.js', '/_app/../index.js', '/_app/x.123456789abc.js', '/_app/app.123456789abc.html']) expect({ p, status: (await get(p)).status }).toEqual({ p, status: 404 });
  expect(appAsset('/favicon.ico')).toBe(null);
});

test('the CSS points at the font files, not data: URLs (#351)', () => {
  expect(APP_CSS).not.toContain('data:font');
  const used = [...new Set([...APP_CSS.matchAll(/url\((\/_app\/font\.[0-9a-f]{12}\.woff2)\)/g)].map((m) => m[1]))];
  expect(used.sort()).toEqual(Object.keys(APP_FONTS).sort());
});

test('size budget: the page, the app and its fonts stay small (#351)', () => {
  // Measured 2026-11-22: HTML 14.5 KB, JS 511 KB gzip (Astryx core is most of it, already imported per component),
  // CSS 54 KB gzip, fonts 70 KB. A dependency bump that grows these past the budget fails here.
  // JS limit 540 -> 560 KB on 2026-11-26: answer modes, the plugin picker's icons and Astryx chat parts (547 KB now).
  // JS limit 560 -> 580 KB on 2026-11-26: chat row and answer menus, toasts, tooltips with keycaps and hotkeys (568 KB now; main was 557).
  // JS limit 560 -> 565 KB on 2026-11-29: main was at 559.6 KB; the connector check (Slack parser) adds 0.6 KB.
  // JS limit 580 -> 585 KB on 2026-11-30: main was at 579.4 KB; the ask-first shop question (two buttons, create mode in the store dialog) adds 0.8 KB.
  // JS limit stays 585 KB on 2026-11-30 after the review fixes: the shop-state helper, the guest wording and the sign-in button add about 0.5 KB. The ask card and the create-mode dialog are not lazy-loaded: the card is part of the chat answer and the dialog reuses the connect dialog's body, so a split chunk would save under 1 KB and add a request on the first shop.
  // JS limit 585 -> 590 KB on 2026-12-06: the AI login picker row and runner land at 585.0 KB, right on the old limit.
  // JS limit stays 590 KB on 2026-12-06: the vault storage warning (saveSecret, keyPersisted, the session-only notice) adds about 1.5 KB (#851).
  // HTML limit 32 -> 34 KB on 2026-11-24: every page carries the settings dialog's CSS and script inline (33.1 KB now).
  // JS limit 590 -> 600 KB on 2026-12-07: interfaces in answers (docs/adr/0004: loader, button, merge and correction flow)
  // bring the app to 594 KB. The renderer itself is the lazy openui.js, budgeted below.
  // JS limit 600 -> 605 KB on 2026-12-23: homework from photos (docs/adr/0007 to 0009: the choices, making photos smaller, the watch on
  // the line) brings the app to 601.1 KB.
  // JS limit 605 -> 610 KB on 2026-12-25: main was at 603.6 KB; the card that recommends Flisk Code (docs/adr/0023) adds 3.3 KB.
  // JS limit 610 -> 615 KB on 2026-12-25: main was at 607.6 KB; the fixes of 24 buttons (keeping typed words, keys and answers) add 2.9 KB.
  // JS limit 615 -> 620 KB on 2026-12-25: main was at 612.9 KB after round 2 of every button; the mail address of a conversation
  // (docs/adr/0022: the card, the chip in the box) adds 2.6 KB.
  // JS limit 620 -> 625 KB on 2026-12-25: photo to PDF, split and reorder run in the browser and add about 5 KB (621.5 KB now).
  // JS limit 625 -> 628 KB on 2026-12-25: the card of a change to code, and the line that names the repository (625.6 KB now).
  // JS limit 628 -> 644 KB on 2026-12-27: the home page that shows what Chat can do, with its 3D bubble (641.4 KB now, docs/adr/0032). three.js is a file of its own and loads later.
  const gz = (s) => gzipSync(s).length;
  const fonts = Object.values(APP_FONTS).reduce((n, b) => n + Math.floor((b.length * 3) / 4), 0);
  const html = chatPage({ login: 'ada', models: [{ id: 'm' }] });
  expect({ html: html.length < 34 * 1024, js: gz(APP_JS) < 644 * 1024, css: gz(APP_CSS) < 70 * 1024, fonts: fonts < 100 * 1024 })
    .toEqual({ html: true, js: true, css: true, fonts: true });
});

test('size budget: the lazy interface bundle (docs/adr/0004) stays small and loads nothing from a CDN', async () => {
  const file = (path) => Bun.file(new URL('../public' + path, import.meta.url)).text();
  const [js, css] = await Promise.all([file(OPENUI_JS_PATH), file(OPENUI_CSS_PATH)]);
  expect({ js: gzipSync(js).length < 950 * 1024, css: gzipSync(css).length < 60 * 1024 }).toEqual({ js: true, css: true });
  expect(js).not.toContain('cdn.jsdelivr.net');
  expect(css).not.toContain('data:font');
});

test('Earth dims behind the text and sinks once a chat starts', async () => {
  const css = await Bun.file(new URL('../web/src/app.css', import.meta.url)).text();
  expect(css).toContain('html[data-scheme=earth].chatting');
  expect(css).toContain('text-shadow');
});

test('the home page is the new design, and the previous one stays at /classic', async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  const get = async (p) => (await worker.fetch(new Request('https://chat.test' + p), env)).text();
  for (const p of ['/', '/next']) expect(await get(p)).toContain('<div id="root">');
  expect(await get('/classic')).not.toContain('<div id="root">');
});

test('phones: the starter chips and the + menu stay readable over the Earth', async () => {
  const css = await Bun.file(new URL('../web/src/app.css', import.meta.url)).text();
  expect(css).toContain('.chips button');
  expect(css).toContain('[role=menu]');
});

test('voice talk is wired: the screen listens through /api/talk and speaks through /voice', async () => {
  const src = await Bun.file(new URL('../web/src/Oracle.jsx', import.meta.url)).text();
  expect(src).toContain("'/api/talk'");
  expect(src).toContain("'/voice?l='");
  expect(src).toContain('getUserMedia');
});

test('voice typing sends the recording to /api/transcribe', async () => {
  const src = await Bun.file(new URL('../web/src/App.jsx', import.meta.url)).text();
  expect(src).toContain("'/api/transcribe'");
  expect(src).not.toContain('Voice typing arrives');
});

test('touch screens get 44px tap targets', async () => {
  const css = await Bun.file(new URL('../web/src/app.css', import.meta.url)).text();
  expect(css).toContain('pointer:coarse');
  expect(css).toContain('min-height:44px');
});

test('the computers dialog uses a short key placeholder that fits', async () => {
  const src = await Bun.file(new URL('../web/src/Pickers.jsx', import.meta.url)).text();
  expect(src).toContain('placeholder="Paste key"');
});

test('compressible HTML and /_app/ JS/CSS responses carry Vary: Accept-Encoding while fonts do not (#716)', async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  const get = (p) => worker.fetch(new Request('https://chat.test' + p), env);
  for (const p of ['/', '/ja/', APP_JS_PATH, APP_CSS_PATH]) {
    const r = await get(p);
    expect(r.headers.get('vary')).toBe(p === '/' || p === '/ja/' ? 'Accept-Encoding, Accept-Language, Cookie' : 'Accept-Encoding');
  }
  const firstFont = Object.keys(APP_FONTS)[0];
  if (firstFont) {
    const rf = await get(firstFont);
    expect(rf.headers.get('vary')).toBe(null);
  }
});

test('all locale meta descriptions stay within 160 characters', () => {
  for (const lang of ['en', 'ja', 'zh', 'de', 'hi', 'uk', 'nl', 'ar', 'fr', 'es', 'da', 'tr']) {
    const html = chatPage({ lang });
    const desc = /name="description" content="([^"]+)"/.exec(html)[1];
    const ogDesc = /property="og:description" content="([^"]+)"/.exec(html)[1];
    const twDesc = /name="twitter:description" content="([^"]+)"/.exec(html)[1];
    expect(desc.length).toBeLessThanOrEqual(160);
    expect(ogDesc).toBe(desc);
    expect(twDesc).toBe(desc);
  }
});

test('localized pages emit og:title and twitter:title matching <title>', () => {
  for (const lang of ['en', 'ja', 'zh', 'de', 'hi', 'uk', 'nl', 'ar', 'fr', 'es']) {
    const html = chatPage({ lang });
    const title = /<title>([^<]+)<\/title>/.exec(html)[1];
    const ogTitle = /property="og:title" content="([^"]+)"/.exec(html)[1];
    const twTitle = /name="twitter:title" content="([^"]+)"/.exec(html)[1];
    expect(ogTitle).toBe(title);
    expect(twTitle).toBe(title);
  }
});

// #164: the home page is per visitor (login, models, theme) and stays no-store, so it must stay small; the static CSS and JS
// live in hashed /_app/ files that a returning visitor keeps for a year.
const home = async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  return worker.fetch(new Request('https://chat.test/'), env);
};

test('the home HTML is under 30 KB and its static inline code stays small (#164)', async () => {
  const res = await home();
  const html = await res.text();
  expect(res.status).toBe(200);
  expect(new TextEncoder().encode(html).length).toBeLessThan(30 * 1024);
  const inline = [...html.matchAll(/<(style|script)\b[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]);
  // The per-visitor values (login, models, theme, map position) are allowed inline: they change on every visit.
  const staticCode = inline.filter((b) => !b.startsWith('window.__BOOT__='));
  expect(inline.some((b) => b.startsWith('window.__BOOT__='))).toBe(true);
  // What stays inline is small (the bar's few lines, a style); the Earth client and the app are hashed files. This stops static code
  // from growing back toward the old 183 KB.
  expect(staticCode.reduce((n, b) => n + b.length, 0)).toBeLessThan(2 * 1024);
});

test('the home HTML links the hashed app files instead of carrying them (#164)', async () => {
  const html = await (await home()).text();
  expect(html).toContain(`href="${APP_CSS_PATH}"`);
  expect(html).toContain(`src="${APP_JS_PATH}"`);
  expect(html).toContain(`src="${EARTH_PATH}"`);
});

test('the Earth script is served at a name made from its content, kept for a year (#164)', async () => {
  const { EARTH_JS } = await import('../src/earth.js');
  expect(EARTH_PATH).toMatch(/^\/_app\/earth\.[0-9a-f]{12}\.js$/);
  const res = appAsset(EARTH_PATH);
  expect([res.status, res.headers.get('cache-control'), res.headers.get('content-type')]).toEqual([200, 'public, max-age=31536000, immutable', 'text/javascript; charset=utf-8']);
  expect(await res.text()).toBe(EARTH_JS);
  // An old name gets today's file, not kept (never a stale mix); a made-up name is not a file.
  expect(appAsset('/_app/earth.000000000000.js').headers.get('cache-control')).toBe('no-store');
  expect(appAsset('/_app/earth.zzzzzzzzzzzz.js')).toBe(null);
});

test('the per-visitor home HTML stays no-store (#164)', async () => {
  const res = await home();
  expect(res.headers.get('cache-control')).toBe('no-store');
});

test('the server HTML of a logged-out page has a heading, text and a noscript message (#625)', () => {
  for (const lang of ['en', 'ja']) {
    const html = chatPage({ lang });
    expect(html.match(/<h1[ >]/g).length).toBe(1);
    expect(html).toContain('<noscript>');
    const text = html.slice(html.indexOf('<div id="root">'), html.indexOf('</main>')).replace(/<[^>]+>/g, ' ');
    expect(text.split(/\s+/).filter(Boolean).length).toBeGreaterThanOrEqual(40);
  }
});

test('a guest, which is also what a crawler is, gets the same text inside <noscript>', async () => {
  const { default: worker } = await import('../src/index.js');
  const html = await (await worker.fetch(new Request('https://chat.test/'), { SESSION_SECRET: 'x'.repeat(32) })).text();
  const text = /<noscript>([\s\S]*?)<\/noscript>/.exec(html)[1];
  expect(text).toContain('<h1>Ask once. Get it done.</h1>');
  expect(text.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length).toBeGreaterThanOrEqual(50);
  expect(html).toContain('<div id="root"></div>');
});

test('the static home is left out for a signed-in visitor and for an embed (#625)', () => {
  expect(chatPage({ login: 'ada' })).not.toContain('<h1');
  expect(chatPage({ embed: true })).not.toContain('<h1');
  expect(chatPage({ embed: true })).not.toContain('<noscript>');
});

test('each page has one address, and only the home pages are for search (#624, #629, #637)', async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  const get = (p) => worker.fetch(new Request('https://chat.test' + p), env);
  for (const [from, to] of [['/ja', '/ja/'], ['/de?utm=x', '/de/?utm=x'], ['//', '/'], ['//evil.example//x', '/evil.example/x']]) {
    const res = await get(from);
    expect({ from, status: res.status, to: res.headers.get('location') }).toEqual({ from, status: 301, to });
  }
  for (const p of ['/', '/ja/']) expect(await (await get(p)).text()).toContain('content="index,follow"');
  for (const p of ['/settings', '/classic']) expect(await (await get(p)).text()).not.toContain('content="index,follow"');
});

test('the page policy lets the shared bar load its fonts from flisk.si', async () => {
  const { default: worker } = await import('../src/index.js');
  const r = await worker.fetch(new Request('https://chat.test/'), { SESSION_SECRET: 'x'.repeat(32) });
  expect(r.headers.get('content-security-policy')).toMatch(/font-src [^;]*https:\/\/flisk\.si/);
});

test('localized pages load dictionary scripts from hashed immutable /_app/ files under 25 KB HTML (#623)', async () => {
  const { default: worker } = await import('../src/index.js');
  const env = { SESSION_SECRET: 'x'.repeat(32) };
  for (const lang of ['ja', 'zh', 'hi', 'de', 'uk', 'nl', 'ar', 'fr', 'es', 'da', 'tr']) {
    const res = await worker.fetch(new Request(`https://chat.test/${lang}/`), env);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(new TextEncoder().encode(html).length, lang).toBeLessThan(25 * 1024);
    expect(html).toContain('window.__LANG_FORCED=true');
    const scriptPath = new RegExp(`<script src="(/_app/i18n-${lang}\\.[0-9a-f]{12}\\.js)"></script>`).exec(html)?.[1];
    expect(scriptPath, lang).toBeTruthy();
    const assetRes = await worker.fetch(new Request(`https://chat.test${scriptPath}`), env);
    expect(assetRes.status).toBe(200);
    expect(assetRes.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
    expect(assetRes.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
    expect(assetRes.headers.get('x-content-type-options')).toBe('nosniff');
    expect(assetRes.headers.get('vary')).toBe('Accept-Encoding');
    const body = await assetRes.text();
    expect(body).toContain(`L="${lang}",F=!!window.__LANG_FORCED`);
    expect(() => new Function(body)).not.toThrow();
    expect(html).not.toContain(body.slice(0, 120));
  }
  const stale = await worker.fetch(new Request('https://chat.test/_app/i18n-ja.000000000000.js'), env);
  expect([stale.status, stale.headers.get('cache-control')]).toEqual([200, 'no-store']);
  expect((await worker.fetch(new Request('https://chat.test/_app/i18n-xx.000000000000.js'), env)).status).toBe(404);
  const jaPath = /<script src="(\/_app\/i18n-ja\.[0-9a-f]{12}\.js)"><\/script>/.exec(chatPage({ lang: 'ja' }))[1];
  const postRes = await worker.fetch(new Request(`https://chat.test${jaPath}`, { method: 'POST' }), env);
  expect([postRes.status, postRes.headers.get('allow')]).toEqual([405, 'GET, HEAD']);
  expect(chatPage({ lang: 'en' })).not.toContain('/_app/i18n-');
  // One hashed file serves both explicit /ja/ and browser-detected Accept-Language: ja on /.
  const autoHtml = chatPage({ lang: 'ja', chosen: false });
  expect(autoHtml).toContain('window.__LANG_FORCED=false');
  expect(autoHtml).toContain(jaPath);
});

test('the page can be installed, and tells search engines what it is (#603, #635)', async () => {
  const html = chatPage({ lang: 'de' });
  expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest">');
  const facts = JSON.parse(html.match(/<script type="application\/ld\+json">([^<]*)<\/script>/)[1]);
  expect(facts).toMatchObject({ '@type': 'WebApplication', name: 'Flisk Chat', url: 'https://chat.flisk.si/de/', inLanguage: 'de' });
  const worker = (await import('../src/index.js')).default;
  const res = await worker.fetch(new Request('https://chat.flisk.si/manifest.webmanifest'), {});
  expect(res.headers.get('content-type')).toBe('application/manifest+json');
  const app = await res.json();
  expect(app).toMatchObject({ start_url: '/', display: 'minimal-ui' });
  for (const icon of app.icons) expect((await worker.fetch(new Request('https://chat.flisk.si' + icon.src), {})).status).toBe(200);
  expect(chatPage({})).toContain('<title>Flisk Chat: make a website or app from one sentence</title>');
});

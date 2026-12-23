import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { chatPage } from '../src/app-page.js';
import worker from '../src/index.js';
import { compactMessagePage, documentPage } from '../src/page.js';

// Flisk Sans is the one typeface of every Flisk site (flisk-sh/flisk-themes, docs/adr/0001): one shared stylesheet, no font file in this repo.
const SHEET = 'https://flisk.si/assets/fonts/flisk-sans.css?v=1';
const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

test('every page kind links the shared stylesheet and no old text font', () => {
  const pages = [chatPage({ login: '', connected: [], models: [], theme: 'earth' }), documentPage('Privacy', '<p>x</p>'), compactMessagePage('Gone', 'x')];
  for (const html of pages) {
    expect(html).toContain(`<link rel="stylesheet" href="${SHEET}">`);
    expect(html).not.toContain('Instrument');
    expect(html).not.toContain('Figtree');
    expect(html).not.toContain('Inter,ui-sans-serif');
  }
});

test('the policy lets the stylesheet and the font files in', async () => {
  const res = await worker.fetch(new Request('https://chat.flisk.si/privacy'), { PUBLIC_ORIGIN: 'https://chat.flisk.si', ASSETS: { fetch: async () => new Response('', { status: 404 }) } }, { waitUntil() {} });
  const csp = res.headers.get('content-security-policy');
  expect(csp).toMatch(/style-src [^;]*https:\/\/flisk\.si/);
  expect(csp).toMatch(/font-src [^;]*https:\/\/raw\.githubusercontent\.com/);
  // The bar still loads its fonts from flisk.si until it moves to Flisk Sans.
  expect(csp).toMatch(/font-src [^;]*https:\/\/flisk\.si/);
});

test('the Astryx theme loads no Figtree and its tokens name Flisk Sans', () => {
  expect(read('../web/astryx-themes.js')).not.toMatch(/^import .*fonts\.css/m);
  const css = read('../web/src/app.css');
  expect(css).toContain('--font-family-body:"Flisk Sans"');
  expect(css).toContain('--text-heading-1-weight:450');
  expect(css).toContain('letter-spacing:-.016em');
});

test('the privacy page says the typeface comes from GitHub, which sees the IP address', () => {
  expect(read('../PRIVACY.md')).toMatch(/Flisk Sans, loads from GitHub \(raw\.githubusercontent\.com[^)]*\), so GitHub receives your IP address/);
});

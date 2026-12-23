// The shared Flisk header (GEL guard site-chrome): on Flisk's own pages, never on a page chat draws for a visitor.
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { chatPage } from '../src/app-page.js';
import worker, { handle, publishShop } from '../src/index.js';
import { isShopPath, withSecurityHeaders } from '../src/security-headers.js';
import { cleanShop, renderShopPage } from '../src/shop.js';
import { fakeD1 } from './d1.js';
import { cleanSite, renderSite } from '../src/sites.js';

const BAR = 'https://flisk.si/assets/bar.js';

describe('the shared Flisk header', () => {
  test("Flisk's own pages load it", async () => {
    expect(chatPage({})).toContain(BAR);
    expect(await Bun.file(new URL('../web/index.html', import.meta.url)).text()).toContain(BAR);
  });

  test.each([
    ['a website', { layout: 'menu', title: 'Crumb', sections: [{ name: 'Bread', items: [{ name: 'Sourdough', price: '£4' }] }] }],
    ['a quiz', { layout: 'quiz', title: 'Capitals', questions: [{ prompt: 'France?', choices: ['Paris', 'Lyon'], correctIndex: 0 }] }],
    ['an app', { layout: 'app', blueprint: 'inventory', title: 'Bikes' }],
  ])("%s a visitor made keeps its own layout", (_, spec) => {
    const html = renderSite(cleanSite(spec));
    expect(html).toContain(spec.title);
    expect(html).not.toContain(BAR);
  });

  test("a visitor's shop keeps its own layout", () => {
    const html = renderShopPage(cleanShop({ name: 'Crumb', collections: ['Bread'] }), { id: '0123456789abcdef', page: 'home' });
    expect(html).toContain('Crumb');
    expect(html).not.toContain(BAR);
  });
});

// The shop paths show a visitor's pages or a bare 404, so their policy lets no Flisk script in.
describe('the policy on shop paths', () => {
  const ORIGIN = 'https://chat.test';
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  const env = () => ({ PUBLIC_ORIGIN: ORIGIN, SESSION_SECRET: 'x'.repeat(32), DB: fakeD1(schema) });
  const csp = (res) => res.headers.get('content-security-policy');

  test('a missing shop loads no script and cannot be framed', async () => {
    const res = await worker.fetch(new Request(`${ORIGIN}/shop/0123456789abcdef`), env());
    expect(res.status).toBe(404);
    expect(csp(res)).toContain("default-src 'none'");
    expect(csp(res)).toContain("frame-ancestors 'none'");
    expect(csp(res)).not.toContain('script-src');
    expect(await res.text()).not.toContain('<script');
  });

  test('an existing shop keeps its own policy and has no Flisk header', async () => {
    const e = env();
    const { url } = await publishShop(e, 'ada', cleanShop({ name: 'Crumb', collections: ['Bread'] }), ORIGIN);
    const res = await handle(new Request(url), e, {});
    expect(res.status).toBe(200);
    expect(csp(res)).toMatch(/script-src 'nonce-/);
    expect(await res.text()).not.toContain(BAR);
  });

  test('only a shop path gets the closed fallback', () => {
    const fallback = (path) => csp(withSecurityHeaders(new Response(''), { path }));
    expect(isShopPath('/shop/x')).toBe(true);
    expect(fallback('/shop/x')).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(fallback('/x')).toBe("frame-ancestors 'self' https://analytics.flisk.si");
  });
});

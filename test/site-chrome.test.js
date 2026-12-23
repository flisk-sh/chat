// The shared Flisk header (GEL guard site-chrome): on Flisk's own pages, never on a page chat draws for a visitor.
import { describe, expect, test } from 'bun:test';
import { chatPage } from '../src/app-page.js';
import { cleanShop, renderShopPage } from '../src/shop.js';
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

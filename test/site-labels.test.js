// The words chat puts on a published page follow the language of the page.
import { expect, test } from 'bun:test';
import { runTask } from '../src/loop.js';
import { LABEL_KEYS, LABEL_WORDS, siteLabel } from '../src/site-labels.js';
import { cleanSite, renderSite } from '../src/sites.js';

const text = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');
const prices = (title, about, name) => cleanSite({ layout: 'prices', title, about, plans: [{ name, price: '150', features: ['12'] }, { name: `${name} 2`, price: '250', best: true, features: ['24'] }], faq: [{ q: '?', a: '!' }], contact: { email: 'hi@moon.example' } });

test.each(Object.keys(LABEL_WORDS))('%s has every word, with the name and the link in it', (lang) => {
  expect(LABEL_WORDS[lang]).toHaveLength(LABEL_KEYS.length);
  for (const k of LABEL_KEYS) {
    const word = siteLabel(lang, k);
    expect(word.trim()).toBeTruthy();
    expect(word).not.toMatch(/[<>&"]/);
    for (const hole of ['{name}', '{url}']) expect(word.includes(hole)).toBe(k.includes(hole));
  }
});

test('a price page asked for in Arabic has no English headings, and its arrows point the other way', () => {
  const s = prices('زهور دبي', 'أجمل الورود في دبي', 'باقة ورد');
  s.contact = { email: 'hi@moon.example' };
  const html = renderSite(s, '', 'ar');
  expect(html).toContain('dir="rtl"');
  expect(text(html)).toContain('اختر الباقة');
  expect(text(html)).toContain('اختر باقة ورد');
  expect(text(html).replace('Flisk Chat', '').replace('hi@moon.example', '')).not.toMatch(/[A-Za-z]{3}/);
  expect(text(html)).not.toContain('→');
});

test('an English page asked for in Ukrainian keeps English headings, a Ukrainian one does not', () => {
  expect(text(renderSite(prices('Moon Roast', 'Fresh coffee every day', 'Small'), '', 'uk'))).toContain('Pick a plan');
  expect(text(renderSite(prices('Кав’ярня', 'Кава щодня', 'Мала'), '', 'uk'))).toContain('Оберіть тариф');
  expect(text(renderSite(prices('Bäckerei Luna', 'Brot', 'Klein'), '', 'de'))).toContain('Tarif wählen');
});

test('the page is made and then every free AI is used up: the person gets the link, no error and no web results', async () => {
  const LINK = 'https://chat.flisk.si/s/0123456789abcdef';
  const events = [];
  let asked = 0, searched = 0;
  const r = await runTask({
    task: 'أنشئ صفحة ويب لمتجر ورد صغير في دبي مع قائمة منتجات وأسعار ونموذج طلب', lang: 'ar', mode: 'chat', wait: async () => {}, emit: (e) => events.push(e),
    computer: { noServer: true, start: async () => ({ error: 'needs a computer' }) },
    photo: async () => '', publish: async () => ({ url: LINK }), search: async () => { searched++; return { results: [{ title: 'x', url: 'https://example.com', snippet: 'x' }] }; },
    model: async () => (asked++ ? { error: 'Every free model is busy.', kind: 'busy' } : { text: JSON.stringify({ site: { layout: 'prices', title: 'زهور دبي', plans: [{ name: 'باقة', price: '150' }] } }) }),
  });
  expect(r.answer).toBe(`صفحتك جاهزة: ${LINK}`);
  expect(r.error).toBeNull();
  expect(events.some((e) => e.type === 'error')).toBe(false);
  expect([asked, searched]).toEqual([2, 0]);
});

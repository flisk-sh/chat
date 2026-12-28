// Every example chip on the empty chat ends in a live page on the first try, with no question back and content that fits.
// On 2026-12-21 "A coffee shop website" went through nine busy models and came back with "What kind of page do you want?".
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { inventedAddress, runTask } from '../src/loop.js';
import { sitePhoto } from '../src/photo.js';
import { asksShowSite, SHOW_SITE_NOTE, taskPrompt } from '../src/prompt.js';
import { CHIPS } from '../src/starter-chips.js';
import { UK } from '../src/i18n-uk.js';
import { UK as UK_CLASSIC } from '../src/i18n.js';
import { STARTERS, labFor, starterFor } from '../src/starters.js';
import { cleanSite, photoPrompt, renderSite } from '../src/sites.js';

const read = (p) => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const LINK = 'https://chat.flisk.si/s/0123456789abcdef';
const noModel = async () => { throw new Error('an example chip must not need the model'); };

async function send(task, { model = noModel, history = [], publish, lang } = {}) {
  const published = [];
  const photos = [];
  const events = [];
  const r = await runTask({
    task, history, mode: 'chat', model, lang, wait: async () => {},
    computer: { noServer: true, start: async () => ({ error: 'needs a computer' }) },
    publish: publish || (async (html) => { published.push(html); return { url: LINK }; }),
    photo: async (p) => { photos.push(p); return ''; },
    emit: (e) => events.push(e),
  });
  return { r, published, photos, events };
}

describe('the example chips', () => {
  test('both chat pages show exactly these four examples, and the app carries none of their ready pages', () => {
    expect(CHIPS.map((s) => s.label)).toEqual(['A coffee shop website', 'A wedding invite page', 'A bakery menu page', 'A lab report']);
    expect(read('src/page.js')).toContain('${CHIPS.map((x) => `<button type="button" class="eg" data-t="${esc(x.prompt)}">${esc(x.label)}</button>`)');
    expect(read('web/src/App.jsx')).toContain('const GUEST_STARTERS = CHIPS;');
    const built = read('src/app.generated.js'); // what / really serves
    for (const s of STARTERS) expect(built).toContain(s.prompt);
    // The ready pages stay in the Worker: in the app's bundle they pushed it over its size budget.
    for (const s of STARTERS) expect(built).not.toContain(s.site.title);
  });

  for (const s of STARTERS) {
    test(`"${s.label}" publishes its page on the first try, with no model call and no question`, async () => {
      const { r, published, events } = await send(s.prompt);
      expect(r.error).toBeNull();
      expect(r.links).toEqual([LINK]);
      expect(published).toHaveLength(1);
      expect(r.answer.startsWith(`Here is your `)).toBe(true);
      expect(r.answer).toContain(LINK);
      expect(r.answer).not.toContain('?');
      expect(r.stats.firstAction).toBe('site');
      expect(events.filter((e) => e.type === 'answer').map((e) => e.text)).toEqual([r.answer]);
      // Without this event the page shows a bare link: no Preview, no Open, no Keep this page.
      expect(events.filter((e) => e.published).map((e) => e.published)).toEqual([LINK]);
      expect(events.some((e) => e.type === 'reroute' || e.type === 'retry')).toBe(false);
    });
  }

  test('"A lab report" is answered at once in English and Ukrainian, with no page and no invented measurement', async () => {
    const lab = CHIPS.find((c) => c.label === 'A lab report');
    expect(UK_CLASSIC[lab.prompt]).toBe(UK[lab.prompt]);
    for (const task of [lab.prompt, UK[lab.prompt]]) {
      const { r, published, events } = await send(task);
      expect(r.error).toBeNull();
      expect(published).toEqual([]);
      expect(events.filter((e) => e.type === 'answer').map((e) => e.text)).toEqual([r.answer]);
      expect(r.answer).toContain('g = 4π²l / T²');
      expect(r.answer.match(/\| 10 \| — \| — \| — \|/g)).toHaveLength(3); // docs/adr/0011
    }
    expect((await send(UK[lab.prompt])).r.answer).toContain('Мета');
    // The visitor's own lab, and the numbers they send next, go to the model.
    expect(labFor('Do a lab report: find the density of water')).toBeNull();
    expect(labFor('10.1, 14.3, 20.1', [{ role: 'user', content: lab.prompt }, { role: 'assistant', content: 'x' }])).toBeNull();
  });

  test('each page carries the photo that ships with chat, with no drawing service asked', async () => {
    const ASSETS = { fetch: async (u) => new Response(readFileSync(new URL('../public' + new URL(u).pathname, import.meta.url)), { headers: { 'content-type': 'image/jpeg' } }) };
    const noService = async () => { throw new Error('no drawing service'); };
    for (const s of STARTERS) {
      const pic = await sitePhoto({ ASSETS }, 'anon-1', 'a photo', { file: s.photoFile, fetchImpl: noService });
      expect(renderSite(cleanSite(s.site), pic)).toContain('--photo:url(data:image/jpeg;base64,/9j/');
      expect(pic.length).toBeLessThan(300_000);
    }
    // A missing file falls back to drawing one.
    let asked = 0;
    await sitePhoto({ ASSETS: { fetch: async () => new Response('', { status: 404 }) } }, 'anon-1', 'a photo', { file: '/starters/x.jpg', fetchImpl: async () => { asked++; return new Response('', { status: 500 }); } });
    expect(asked).toBe(1);
  });

  test('each page fits what was asked: the right photo, button and parts', async () => {
    const [coffee, wedding, bakery] = await Promise.all(STARTERS.map((s) => send(s.prompt)));
    expect(coffee.photos[0]).toMatch(/coffee/i);
    expect(coffee.photos[0]).toMatch(/latte|espresso|barista/i);
    expect(coffee.published[0]).toContain('Cappuccino');
    expect(coffee.published[0]).toContain('Opening hours');
    expect(wedding.photos[0]).toMatch(/wedding/i);
    expect(wedding.published[0]).toContain('RSVP');
    expect(bakery.photos[0]).toMatch(/bakery|loaves|bread/i);
    expect(bakery.published[0]).toContain('Sourdough');
    expect(bakery.published[0]).toContain('Opening hours');
    for (const page of [coffee, wedding, bakery].map((x) => x.published[0])) {
      expect(page).not.toMatch(/Book a table|stew/i);
      expect(page).not.toMatch(/Add your|id="contact"|#contact/); // no invented contacts, and no note for the maker (#586)
    }
  });

  test('an example with a trailing dot or extra spaces is still the example', () => {
    expect(starterFor('  A one-page website for my coffee shop.  ')).toBe(STARTERS[0]);
    expect(starterFor('a one-page WEBSITE for my coffee shop')).toBe(STARTERS[0]);
  });

  test('what the visitor typed themselves, or a later turn, goes to the model', async () => {
    expect(starterFor('A one-page website for my coffee shop called Moon Roast')).toBeNull();
    const history = [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'Hello!' }];
    expect(starterFor(STARTERS[0].prompt, history)).toBeNull();
    // The page sends the new task as the last history entry too: that alone is still a first message.
    expect(starterFor(STARTERS[0].prompt, [{ role: 'user', content: STARTERS[0].prompt }])).toBe(STARTERS[0]);
    let asked = 0;
    const r = await send('A one-page website for my coffee shop called Moon Roast', { model: async () => (asked++ ? { text: '{"say": "Done: ' + LINK + '"}' } : { text: '{"site": {"layout": "menu", "title": "Moon Roast", "sections": [{"name": "Coffee", "items": [{"name": "Latte"}]}]}}' }) });
    expect(asked).toBe(2);
    expect(r.published[0]).toContain('Moon Roast');
  });

  test('when publishing fails, the model makes the page instead of the visitor seeing an error', async () => {
    let asked = 0;
    const replies = ['{"site": {"layout": "menu", "title": "Bean There", "sections": [{"name": "Coffee", "items": [{"name": "Espresso"}]}]}}', `{"say": "Here it is: ${LINK}"}`];
    let tries = 0;
    const { r } = await send(STARTERS[0].prompt, {
      model: async () => ({ text: replies[asked++] }),
      publish: async () => (tries++ ? { url: LINK } : { error: 'publish is down' }),
    });
    expect(asked).toBe(2);
    expect(r.links).toEqual([LINK]);
  });
});

describe('a typed show-only page ask is built, never asked about', () => {
  test('each example prompt routes to the site builder: the model is told to send one "site" action and not to ask', () => {
    for (const s of STARTERS) {
      expect(asksShowSite(s.prompt)).toBe(true);
      expect(taskPrompt({ task: s.prompt })).toContain(SHOW_SITE_NOTE);
    }
    for (const t of ['Build me a website for my coffee shop', 'a landing page for my yoga studio', 'Make a one-page website for my bakery Golden Crust']) expect(asksShowSite(t)).toBe(true);
  });

  test('apps, questions and work on an existing page are not show-only page asks', () => {
    for (const t of ['promote my website', 'a booking system for my salon', 'a CRM for my coffee shop', 'what is a landing page?', 'how do I make a website', 'a quiz page about coffee', 'a todo app', 'fix my website']) {
      expect(asksShowSite(t)).toBe(false);
      expect(taskPrompt({ task: t })).not.toContain(SHOW_SITE_NOTE);
    }
  });

  test('a model that asks "what kind of page?" is sent back once and the page is made', async () => {
    const seen = [];
    const replies = [
      '{"say": "What kind of page do you want? A landing page with a photo of your coffee shop, a menu page, or a prices page?"}',
      '{"site": {"layout": "menu", "title": "Moon Roast", "photo": "a latte on a coffee shop counter", "sections": [{"name": "Coffee", "items": [{"name": "Latte", "price": "€3"}]}]}}',
      `{"say": "Here is your page: ${LINK}"}`,
    ];
    const { r, published } = await send('A one-page website for my coffee shop Moon Roast', { model: async (messages) => { seen.push(messages.at(-1).content); return { text: replies.shift() }; } });
    expect(published).toHaveLength(1);
    expect(r.answer).toContain(LINK);
    expect(r.answer).not.toContain('What kind of page');
    expect(seen[1]).toContain('Do not ask the user anything');
    expect(r.stats.askedBack).toBe(true);
  });

  test('it is sent back only once: a second question reaches the visitor', async () => {
    const replies = ['{"say": "Which colours do you like?"}', '{"say": "Which colours do you like, really?"}'];
    const { r } = await send('A one-page website for my coffee shop Moon Roast', { model: async () => ({ text: replies.shift() || '{"say": "ok"}' }) });
    expect(r.answer).toContain('really?');
  });
});

describe('a menu page that the model leaves bare still fits a coffee shop or a bakery', () => {
  test('no "Book a table" button and no restaurant dish by default', () => {
    const spec = cleanSite({ layout: 'menu', title: 'Bean There', sections: [{ name: 'Coffee', items: [{ name: 'Espresso' }] }] });
    expect(renderSite(spec)).not.toContain('Book a table');
    expect(renderSite({ ...spec, contact: { phone: '020 7946 0958' } })).toContain('Visit us');
    expect(photoPrompt(spec)).not.toMatch(/signature dish|in the restaurant/);
    // A model that names its own button still gets it.
    expect(renderSite({ ...{ ...spec, button: 'Book a table' }, contact: { phone: '020 7946 0958' } })).toContain('Book a table');
  });
});

test('a page asked for in another language of the site is a page to make at once, a shop, an app or a question is not (#757)', () => {
  for (const t of ['أنشئ صفحة ويب لمتجر ورد صغير في دبي مع قائمة منتجات وأسعار ونموذج طلب', 'Зроби сайт для моєї кав’ярні', 'Створи сторінку для весілля', 'Сделай страницу для пекарни', 'Erstelle eine Website für meine Bäckerei', 'Haz una página web para mi cafetería', 'Crée un site pour mon restaurant', 'Maak een website voor mijn bakkerij', 'Lav en hjemmeside til min café', 'Kafem için web sitesi yap', 'मेरी बेकरी के लिए वेबसाइट बनाओ', 'カフェのホームページを作って', '为我的咖啡店做一个网站']) expect([t, asksShowSite(t)]).toEqual([t, true]);
  for (const t of ['Зроби сайт інтернет-магазин з кошиком', 'Створи додаток для звичок', 'Erstelle eine Website mit Warenkorb', 'Crée une application', 'كيف أنشئ صفحة ويب؟', 'Як створити сайт?', 'なぜサイトを作るの？', 'Переклади цей текст']) expect([t, asksShowSite(t)]).toEqual([t, false]);
});

test('a page asked for in Arabic is made without a computer when the model starts one first (#757)', async () => {
  const ask = 'أنشئ صفحة ويب لمتجر ورد صغير في دبي مع قائمة منتجات وأسعار ونموذج طلب';
  const seen = [];
  const replies = [
    '{"write": {"path": "index.html", "content": "<h1>ورد</h1>"}}',
    '{"site": {"layout": "menu", "title": "ورد دبي", "sections": [{"name": "باقات", "items": [{"name": "ورد أحمر", "price": "120"}]}]}}',
    `{"say": "صفحتك جاهزة: ${LINK}"}`,
  ];
  const { r, published } = await send(ask, { model: async (messages) => { seen.push(messages.at(-1).content); return { text: replies.shift() }; } });
  expect(seen[1]).toContain('No computer is needed for this page');
  expect(published).toHaveLength(1);
  expect(r.answer).toContain(LINK);
});

// A backup model said "published at https://serenity-yoga.flisk.si" and no page was made (#751, live on 2026-12-28).
describe('an address that chat never made', () => {
  const ask = 'Make a one-page website for my yoga studio in Lisbon with a signup form with name, email and message';
  const lie = '{"say": "Your Serenity Yoga page is published at https://serenity-yoga.flisk.si. The form is an example."}';
  test('is sent back once, and the page is made', async () => {
    const seen = [], replies = [lie, '{"site": {"layout": "landing", "title": "Serenity Yoga", "tagline": "Yoga in Lisbon", "features": [{"title": "Classes", "text": "Every day"}]}}', `{"say": "Here it is: ${LINK}"}`];
    const { r, published } = await send(ask, { model: async (messages) => { seen.push(messages.at(-1).content); return { text: replies.shift() }; } });
    expect(seen[1]).toContain('No page exists');
    expect(published).toHaveLength(1);
    expect(r.answer).toContain(LINK);
  });
  test('said again, it never reaches the person: the answer says that there is no page, in their language', async () => {
    const { r, events } = await send(ask, { model: async () => ({ text: lie }) });
    expect(r.answer).toBe('No page was made this time, so there is no link. Please ask again.');
    expect(JSON.stringify(events.filter((e) => e.type === 'answer'))).not.toContain('serenity-yoga');
    const uk = await send('Зроби сторінку для моєї студії йоги у Львові', { lang: 'uk', model: async () => ({ text: '{"say": "Сторінка тут: https://yoga-lviv.flisk.si/"}' }) });
    expect(uk.r.answer).toBe('Цього разу сторінку не створено, тому посилання немає. Спробуйте попросити ще раз.');
  });
  test('a real address stays: from this chat, from the ask, and a site of Flisk without a page of its own', () => {
    expect(inventedAddress(`It is still at ${LINK}.`, [`your page: ${LINK}`])).toBe(false);
    expect(inventedAddress('Read https://flisk.si and https://example.com/page', [])).toBe(false);
    expect(inventedAddress('Open Yoga.FLISK.si/', ['see https://yoga.flisk.si'])).toBe(false);
    expect(inventedAddress('It is on https://yoga.netlify.app', ['yoga'])).toBe(true);
    expect(inventedAddress('https://chat.flisk.si/s/ffffffffffffffff', [`your page: ${LINK}`])).toBe(true);
  });
});

// The task ended on "Let me use the built-in portfolio layout instead", with no page and no link (#793).
describe('a page that was only announced', () => {
  const ask = 'Make a portfolio website for a freelance photographer named Mila Novak with a gallery of 6 photos';
  const plan = '{"say": "The file-writing approach is hitting size limits. Let me use the built-in portfolio layout instead."}';
  const site = '{"site": {"layout": "portfolio", "title": "Mila Novak", "tagline": "Photographer", "projects": [{"title": "Harbour", "text": "Morning light", "tag": "photo"}]}}';
  test('is asked for once more, and is made', async () => {
    const replies = [plan, site, `{"say": "Here it is: ${LINK}"}`];
    const { r, published } = await send(ask, { model: async () => ({ text: replies.shift() }) });
    expect(published).toHaveLength(1);
    expect(published[0]).toContain('Mila Novak');
    expect(r.answer).toContain(LINK);
  });
  test('announced again, the answer says that there is no page', async () => {
    let asked = 0;
    const { r } = await send(ask, { model: async () => { asked++; return { text: plan }; } });
    expect(asked).toBe(2);
    expect(r.answer).toBe('No page was made this time, so there is no link. Please ask again.');
  });
  test('a refusal keeps its reason, and an answer with code in it is not sent back', async () => {
    const no = "I can't make a page that copies a bank's sign-in. I will gladly make one for your own shop.";
    expect((await send(ask, { model: async () => ({ text: JSON.stringify({ say: no }) }) })).r.answer).toBe(no);
    let asked = 0;
    await send(ask, { model: async () => { asked++; return { text: JSON.stringify({ say: 'Here is the code:\n```html\n<h1>Mila</h1>\n```' }) }; } });
    expect(asked).toBe(1);
  });
});

test('a page ask that wants the computer twice gets it', async () => {
  let started = 0, asked = 0;
  await runTask({
    task: 'A one-page website for my coffee shop Moon Roast', mode: 'chat', wait: async () => {}, emit: () => {},
    model: async () => { asked++; return { text: '{"run": "ls"}' }; },
    computer: { noServer: true, start: async () => { started++; return { error: 'needs a computer' }; } },
  });
  expect(asked).toBeGreaterThan(1);
  expect(started).toBeGreaterThan(0);
});

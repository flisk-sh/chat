// Plain facts about a page already made change it with no model call (2026-12-22: every free model busy on the first change).
import { describe, expect, test } from 'bun:test';
import { runTask } from '../src/loop.js';
import { quickEdit } from '../src/quick-edit.js';
import { STARTERS } from '../src/starters.js';
import { cleanSite } from '../src/sites.js';

const bakery = cleanSite(STARTERS[2].site);
const wedding = cleanSite(STARTERS[1].site);
const LINK = 'https://chat.flisk.si/s/0123456789abcdef';
const noModel = async () => { throw new Error('a plain fact must not need the model'); };

describe('quickEdit', () => {
  test('the bakery facts from the live test', () => {
    const s = quickEdit(bakery, 'My bakery is called Luna Bakery. Sourdough is 6.50 and we open at 8:00.');
    expect(s.title).toBe('Luna Bakery');
    expect(s.sections[0].items[0]).toMatchObject({ name: 'Sourdough loaf', price: '€6.50' });
    expect(s.hours).toEqual(['Mon-Fri 8:00-18:00', 'Sat 8:00-14:00', 'Sun closed']);
    expect(bakery.title).toBe('Golden Crust Bakery'); // the old spec is not touched
  });
  test('the wedding facts from the live test', () => {
    const s = quickEdit(wedding, 'We are Anna and Luka, married on 12 June at Villa Bled.');
    expect(s.title).toBe('Anna and Luka are getting married');
    expect(s.when).toBe('12 June · 15:00'); // the hour already on the page stays
    expect(s.where).toBe('Villa Bled');
  });
  test('names, date and venue', () => {
    const s = quickEdit(wedding, 'We are Mia and Tom. The wedding is on 5 July 2027 at Villa Bled');
    expect(s.title).toBe('Mia and Tom are getting married');
    expect(s.when).toBe('5 July 2027 · 15:00');
    expect(s.where).toBe('Villa Bled');
  });
  test('a clause that is not understood sends the whole message to the model', () => {
    expect(quickEdit(bakery, 'Sourdough is 6.50 and make it look more modern')).toBeNull();
    expect(quickEdit(bakery, 'Unicorn is 6.50')).toBeNull(); // not on the page
    expect(quickEdit(bakery, 'Add a contact form')).toBeNull();
  });
});

describe('a change to the page just made', () => {
  test('is published with its photo and no model call', async () => {
    const published = [];
    const html = (await import('../src/sites.js')).renderSite(bakery, 'data:image/jpeg;base64,AAAA');
    const loaded = `${html}<script type="application/json" id="flisk-site">${JSON.stringify(bakery)}</script>`;
    const events = [];
    const r = await runTask({
      task: 'Sourdough is 6.50', history: [{ role: 'user', content: 'A menu page' }, { role: 'assistant', content: `Here: ${LINK}` }],
      mode: 'chat', model: noModel, wait: async () => {}, loadSite: async () => loaded,
      computer: { noServer: true, start: async () => ({ error: 'needs a computer' }) },
      publish: async (h) => { published.push(h); return { url: LINK }; }, photo: async () => '', emit: (e) => events.push(e),
    });
    expect(published).toHaveLength(1);
    expect(published[0]).toContain('€6.50');
    expect(published[0]).toContain('--photo:url(data:image/jpeg;base64,AAAA)');
    expect(JSON.stringify(r)).toContain(LINK);
    expect(JSON.stringify(r)).not.toContain('"layout"'); // never raw JSON
  });

  test('keeps an external /i/<id>.jpg hero photo on quick edit (#825)', async () => {
    const published = [];
    const heroPath = '/i/0123456789abcdef.jpg';
    const html = (await import('../src/sites.js')).renderSite(bakery, heroPath);
    const loaded = `${html}<script type="application/json" id="flisk-site">${JSON.stringify(bakery)}</script>`;
    await runTask({
      task: 'Sourdough is 6.50', history: [{ role: 'user', content: 'A menu page' }, { role: 'assistant', content: `Here: ${LINK}` }],
      mode: 'chat', model: noModel, wait: async () => {}, loadSite: async () => loaded,
      computer: { noServer: true, start: async () => ({ error: 'needs a computer' }) },
      publish: async (h) => { published.push(h); return { url: LINK }; }, photo: async () => '', emit: () => {},
    });
    expect(published).toHaveLength(1);
    expect(published[0]).toContain(`--photo:url(${heroPath})`);
    expect(published[0]).not.toContain('data:image/');
  });
});

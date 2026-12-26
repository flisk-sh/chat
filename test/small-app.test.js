// The small apps (src/app-site.js) and the price page's monthly/yearly switch, pressed in a real browser.
import { afterAll, beforeAll, expect, test } from 'bun:test';
import { chromium } from 'playwright';
import { appDoes, blueprint } from '../src/app-site.js';
import { BLUEPRINTS } from '../src/blueprints.generated.js';
import { runTask } from '../src/loop.js';
import { asksBothPrices, cleanSite, renderSite, withYearly } from '../src/sites.js';

let browser;
beforeAll(async () => { browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE || undefined }); });
afterAll(() => browser?.close());

const open = async (html, { width = 390, time } = {}) => {
  const context = await browser.newContext({ viewport: { width, height: 800 } });
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (time) await page.clock.setFixedTime(new Date(time));
  await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: html }));
  await page.goto('https://chat.test/');
  return { page, errors, close: () => context.close() };
};
const app = (id, data) => renderSite(cleanSite({ layout: 'app', blueprint: id, title: 'T', data }));

test('every small app draws its records when the bundler has wrapped its functions in __name (#769)', async () => {
  for (const { id, parts } of BLUEPRINTS) {
    const html = app(id).replace('const { bp, data', '__name(() => 1, "x"); const { bp, data');
    expect(html).toContain('__name(() => 1, "x")');
    const { page, errors, close } = await open(html);
    expect(errors).toEqual([]);
    expect(await page.locator('.row').count()).toBe(parts[0].rows.length);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await close();
  }
}, 30_000);

test('a habit: add, tick, a streak over days, clear all, dark', async () => {
  const { page, errors, close } = await open(app('habit-tracker', { habits: [{ name: 'Read' }] }), { time: '2026-12-24T12:00:00' });
  await page.fill('form [name=name]', 'Swim');
  await page.click('form .main');
  expect(await page.locator('.row').count()).toBe(2);
  const read = page.locator('.row', { hasText: 'Read' });
  expect(await read.innerText()).toContain('Streak: 0 days');
  for (const [date, streak] of [['2026-12-24', '1 day'], ['2026-12-25', '2 days'], ['2026-12-26', '3 days']]) {
    await page.clock.setFixedTime(new Date(`${date}T12:00:00`));
    await page.reload();
    expect(await read.locator('[type=checkbox]').isChecked()).toBe(false);
    await read.locator('[type=checkbox]').check();
    expect(await read.innerText()).toContain(`Streak: ${streak}`);
  }
  expect(await read.locator('.week').getAttribute('aria-label')).toBe('Done on 3 of the last 7 days');
  await read.locator('[type=checkbox]').uncheck();
  expect(await read.innerText()).toContain('Streak: 2 days');
  await page.clock.setFixedTime(new Date('2026-12-28T12:00:00'));
  await page.reload();
  expect(await read.innerText()).toContain('Streak: 0 days');

  await page.click('#dark');
  await page.reload();
  expect(await page.locator('#dark').getAttribute('aria-pressed')).toBe('true');
  expect(await page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe('rgb(20, 23, 26)');

  await page.getByText('Clear all habits').click();
  expect(await page.locator('.row').count()).toBe(2);
  await page.getByText('Press again to delete all 2').click();
  expect(await page.locator('.row').count()).toBe(0);
  await page.reload();
  expect(await page.locator('.row').count()).toBe(0);
  expect(errors).toEqual([]);
  await close();
}, 30_000);

const ASK = 'A pricing page for a dog-walking service with 3 plans, a monthly/yearly toggle and a FAQ accordion';
const prices = (plans, more = {}) => cleanSite({ layout: 'prices', title: 'Happy Tails', tagline: 'Walks', plans, ...more });

test('a price page has a switch between monthly and yearly prices when it was asked for (#824)', async () => {
  const spec = withYearly(prices([{ name: 'Basic', price: '$29', per: 'month', yearly: '$290' }, { name: 'Plus', price: '$49.50', per: 'month' }, { name: 'Free', price: 'Free' }]), ASK);
  expect(spec.plans.map((p) => p.yearly)).toEqual(['$290', '$594', 'Free']);
  for (const look of ['cinematic', 'editorial']) {
    const { page, close } = await open(renderSite({ ...spec, look }));
    const shown = () => page.locator('.price:visible').allInnerTexts().then((all) => all.map((t) => t.replace(/\s+/g, ' ').toLowerCase()));
    expect(await shown()).toEqual(['$29 / month', '$49.50 / month', 'free']);
    await page.getByLabel('Yearly').check();
    expect(await shown()).toEqual(['$290 / year', '$594 / year', 'free']);
    await close();
  }
}, 30_000);

test('no switch when nobody asked, or when a price is not a number', () => {
  const plan = { name: 'Basic', price: '$29', per: 'month' };
  expect(renderSite(withYearly(prices([plan]), 'A pricing page for a dog walker'))).not.toContain('class="bill"');
  expect(renderSite(withYearly(prices([plan, { name: 'Big', price: 'from 1,200.50' }]), ASK))).not.toContain('class="bill"');
  expect(renderSite(withYearly(prices([{ ...plan, per: 'year' }]), ASK))).not.toContain('class="bill"');
  for (const [ask, both] of [[ASK, true], ['Preise monatlich und jährlich', true], ['ціни помісячно і за рік', true], ['a monthly price list', false]]) expect(asksBothPrices(ask)).toBe(both);
});

test('the model is told what the page can do, so its answer does not promise more', async () => {
  const run = async (task, site) => {
    const seen = [], replies = [JSON.stringify({ site }), '{"say": "ok"}'];
    await runTask({ task, computer: { offline: true }, model: async (m) => { seen.push(JSON.stringify(m)); return { text: replies.shift() }; }, publish: async () => ({ url: 'u' }), photo: async () => '' });
    return seen.at(-1);
  };
  expect(await run('Make a habit tracker app with a 7-day streak', { layout: 'app', title: 'H' })).toContain('Each habit shows the last 7 days and its streak');
  expect(appDoes(blueprint('inventory'))).not.toContain('streak');
  expect(await run(ASK, { layout: 'prices', title: 'Dogs', plans: [{ name: 'Big', price: 'ask us at 12' }] })).toContain('no switch between monthly and yearly');
});

import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { DE } from '../src/i18n-de.js';
import { HOME_WORDS, homeWords } from '../src/i18n-home.js';
import { appAsset, chatPage } from '../src/app-page.js';
import { pickTheme } from '../src/index.js';
import { ANON_COMPUTER_PER_DAY, ANON_CONNECTOR_PER_DAY, ANON_TALK_PER_DAY, ANON_TASKS_PER_DAY, ANON_VOICE_PER_DAY, COMPUTER_PER_DAY, CONNECTOR_PER_DAY, TALK_PER_DAY, TASKS_PER_DAY, VOICE_PER_DAY } from '../src/limits.js';
import { BYO_STEPS } from '../src/loop.js';
import { PHOTOS_PER_LOGIN } from '../src/photo.js';
import { MAX_STEPS } from '../src/prompt.js';
import { FREE_DAY, homeTexts, JOBS, KINDS, LAB_PAGE, PAPER, TESTED } from '../web/src/home/data.js';

const read = (name) => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const tour = read('web/src/home/Tour.jsx');
const css = read('web/src/home/home.css');

describe('the home page says what the code does (docs/adr/0032)', () => {
  test('the free day is the one of the limits', () => {
    expect(FREE_DAY.map(([, signedIn, guest]) => [signedIn, guest])).toEqual([
      [TASKS_PER_DAY, ANON_TASKS_PER_DAY], [COMPUTER_PER_DAY, ANON_COMPUTER_PER_DAY], [PHOTOS_PER_LOGIN, PHOTOS_PER_LOGIN],
      [VOICE_PER_DAY, ANON_VOICE_PER_DAY], [TALK_PER_DAY, ANON_TALK_PER_DAY], [CONNECTOR_PER_DAY, ANON_CONNECTOR_PER_DAY],
    ]);
    expect(KINDS.find((k) => k.id === 'picture').items[0].p).toBe(`up to ${PHOTOS_PER_LOGIN} a day, free`);
  });

  test('the steps are the ones a request may take', () => {
    expect(JOBS[0].hint).toBe(`up to ${MAX_STEPS} steps`);
    expect(JOBS[0].note).toBe(`Up to ${MAX_STEPS} steps on the free AI and ${BYO_STEPS} on your own.`);
  });

  test('the homework result is the one of the last test run', () => {
    const { right, of } = JSON.parse(read('evals/homework/result.json'));
    expect(TESTED).toEqual({ right, of });
  });

  test('the period in the picture is worked out right, and what must be measured stays empty', () => {
    const period = 2 * Math.PI * Math.sqrt(LAB_PAGE.length / LAB_PAGE.g);
    expect(PAPER[1][2]).toBe(`${period.toFixed(2)} s`);
    expect(PAPER.filter(([, how]) => how === 'to measure').every(([, , value]) => value === '—')).toBe(true);
  });

  test('a way of homework chosen on the page is the button that stands out after the photo', () => {
    expect(KINDS.find((k) => k.id === 'homework').items.map((x) => [x.go.way, x.t])).toEqual([['solve', 'Solve it for me'], ['two', 'Show two ways'], ['together', 'Solve it with me']]);
    expect(read('web/src/App.jsx')).toContain('way={homeWay} onPick=');
    expect(read('web/src/Homework.jsx')).toContain("variant={w === way ? 'primary' : 'secondary'}");
  });

  test('the number of languages is the number the page has', () => {
    expect(tour).toContain(`<b>${Object.values(HOME_WORDS)[0].length + 1}</b><p>languages`);
  });
});

describe('the home page speaks every language of the page', () => {
  const written = [...tour.matchAll(/>([A-Za-z][^<>{}=;]*)<\//g), ...tour.matchAll(/(?:aria-label|title)="([^"]+)"/g), ...tour.matchAll(/'(done|your turn|working|next)'/g)].map((m) => m[1].trim());
  test('every text has a translation', () => {
    expect(written.length).toBeGreaterThan(30);
    expect([...homeTexts(), ...written].filter((s) => !(s in DE) && !(s in HOME_WORDS))).toEqual([]);
  });

  test('no translation is empty, missing or left over', async () => {
    const app = read('web/src/App.jsx');
    for (const [en, all] of Object.entries(HOME_WORDS)) {
      expect(all, en).toHaveLength(11);
      expect(all.every((s) => s.trim()), en).toBe(true);
      expect(homeTexts().includes(en) || tour.includes(en) || app.includes(en), `not on the page any more: ${en}`).toBe(true);
    }
    expect(homeWords('uk')['Homework']).toBe('Домашка');
    const ukPath = /<script src="(\/_app\/i18n-uk\.[0-9a-f]{12}\.js)"><\/script>/.exec(chatPage({ lang: 'uk' }))?.[1];
    expect(await appAsset(ukPath).text()).toContain('Домашка');
  });
});

describe('the look', () => {
  const ask = (cookie) => pickTheme(new Request('https://chat.flisk.si/', { headers: { cookie } }));
  test('someone who never chose a look gets light or dark like their device; a chosen look stays', () => {
    expect(ask('')).toEqual({ theme: 'earth', cookie: '', unset: true }); // no cookie is kept, so the next visit is the same
    expect(ask('chat_theme=earth').unset).toBeUndefined();
    expect(ask('flisk_theme=ivory').unset).toBeUndefined();
  });

  test('the page keeps the shared Flisk footer, and a window on another site has none', () => {
    expect(chatPage({})).toContain('<script src="https://flisk.si/assets/footer.js" defer></script>');
    expect(chatPage({ embed: true })).not.toContain('assets/footer.js');
    // In <body> it would lie behind the app, where the Tab key still finds its links.
    expect(css).toContain('body>flisk-footer{display:none}');
  });

  test('nothing moves for a person who asks for less motion', () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion:reduce\)\{\.h-page \*[^}]*animation:none!important;transition:none!important/);
    expect(read('web/src/home/stage.js')).toContain("matchMedia('(prefers-reduced-motion: reduce)')");
  });
});

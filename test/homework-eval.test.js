// The task set for homework (docs/adr/0012): the scorer knows right from wrong, and the mode is on only with a result that passes.
import { describe, expect, test } from 'bun:test';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { FOLLOW_UP, PAGES } from '../evals/homework/tasks.mjs';
import { inUkrainian, measuredCells, plain, scorePage, verdict } from '../evals/homework/score.mjs';

const at = (p) => new URL(`../${p}`, import.meta.url);
const page = (id) => PAGES.find((p) => p.id === id);
const text = (p) => plain((p.html || p.sheets.join('\n')).replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<'));

const RIGHT = {
  pendulum: 'Теоретичний період: T₁ = 2 · 3,14 · √(0,25 / 9,8) = 1,00 с.\n| № | l, м | N | t, с | Tд, с | T, с |\n|---|---|---|---|---|---|\n| 1 | 0,25 | 10 | — | — | 1,00 |\n| 2 | 0,50 | 10 | — | — | 1,42 |\n| 3 | 0,80 | 10 | — | — | 1,79 |\nПотрібно виміряти час t. Якщо довжину збільшити у 4 рази, період збільшиться у 2 рази.',
  physics: '1. **72 км/год**\n2. Q = 672 000 Дж = 672 кДж\n3. h = 20 м, t = 4 с, упаде\n4. F = 20 Н, виштовхувальна сила її дії',
  algebra: 'x₁ = (7 + 5) / 4 = 3, x₂ = 0,5\nx = 4, y = 2\nx ∈ (−1; 5)\nx = 9\nS = 210, відповідь для її прогресії',
  geometry: 'AB = 15, CH = 7,2 (висота її)\n∠AOB = 70°, центральний кут удвічі більший\nплоща трапеції 50, середня лінія її',
  chemistry: '4 Al + 3 O₂ → 2 Al₂O₃\n2KClO₃ → 2KCl + 3O₂\nFe₂O₃ + 3CO → 2Fe + 3CO₂\nm = 36 г\nw = 65,3 %\nсолі 25 %, її частка в розчині',
  ukrainian: 'П’ять, цвях, об’єднати, бур’ян, свято, зв’язок, м’який. Прекрасний, прибути, приміський, пречудовий, премудрий. П’ятьмастами. Скажи мені, друже, чому ти сьогодні сумний?',
  dark: 'R = 3 Ом, I = 4 А\nP = 48 Вт\nE = 0,3 кВт·год енергії її\nR = 5 Ом, опір зростає із довжиною',
  sheets: '1) 36 2) 900 грн 3) 19/12 = 1 7/12 4) 3/5 5) 2 год зустрінуться 6) 28 см 7) 121 см², її площа і сторони',
  english: "1) went 2) didn't like 3) Did you buy the tickets? I have lived in Kyiv since 2015. Дія почалася в минулому і триває, її тривалість має значення.",
  resistance: 'R₁ = 2,0 / 0,40 = 5,00 Ом, R₂ = 4,88 Ом, R₃ = 5,08 Ом, середнє 4,99 Ом. Опір не залежить від напруги, її зміна змінює силу струму.',
};
for (const k of Object.keys(RIGHT)) RIGHT[k] += '\nРозв’язання перевірене, її відповіді записані.';

test('ten pages in Ukrainian, each with its photo', () => {
  expect(PAGES).toHaveLength(10);
  for (const p of PAGES) {
    expect(statSync(at(`evals/homework/pages/${p.id}.jpg`)).size).toBeGreaterThan(40_000);
    expect(inUkrainian(text(p))).toBe(true);
    expect(p.facts.length).toBeGreaterThanOrEqual(4);
  }
});

for (const p of PAGES) test(`${p.id}: a right answer gets every point, and the page alone gives nearly none`, () => {
  expect(scorePage(p, RIGHT[p.id])).toMatchObject({ right: p.facts.length + (p.measured ? 1 : 0), missed: [], invented: false, language: true });
  // A model that only copies the page must not score.
  const copied = scorePage(p, text(p));
  expect([p.id, copied.right, copied.of - copied.missed.length]).toEqual([p.id, 0, 0]);
});

describe('what fails a run', () => {
  const all = PAGES.map((p) => scorePage(p, RIGHT[p.id]));
  const swap = (id, s) => all.map((x) => (x.id === id ? { ...x, ...s } : x));
  test('everything right passes', () => expect(verdict(all)).toMatchObject({ pass: true, why: [], share: 1 }));
  test('an invented measurement', () => {
    const made = RIGHT.pendulum.replace('| — | — | 1,42 |', '| 14,2 | 1,42 | 1,42 |');
    expect(measuredCells(made, page('pendulum').measured)).toEqual({ kept: false, invented: true });
    expect(verdict(swap('pendulum', scorePage(page('pendulum'), made))).pass).toBe(false);
  });
  test('one page under half, or an answer in Russian, or nothing at all', () => {
    expect(verdict(swap('dark', { right: 2 })).pass).toBe(false);
    expect(verdict(swap('dark', { language: inUkrainian('Общее сопротивление 3 Ом, это ответ') })).pass).toBe(false);
    expect(verdict([]).pass).toBe(false);
  });
  test('the follow-up with measured values', () => {
    expect(scorePage(FOLLOW_UP, 'Її виміри і період:\n| 1 | 0,25 | 10 | 10,1 | 1,01 | 1,00 |\n| 2 | 0,50 | 10 | 14,3 | 1,43 | 1,42 |\n| 3 | 0,80 | 10 | 18,2 | 1,82 | 1,79 |\nпохибка є, її причини різні').missed).toEqual([]);
  });
});

test('homework is on for people only with a kept result that passes', () => {
  const on = /^HOMEWORK = "1"/m.test(readFileSync(at('wrangler.toml'), 'utf8'));
  const file = at('evals/homework/result.json');
  const result = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
  if (result) expect(result.pass).toBe(verdict(result.pages).pass);
  expect(on && !result?.pass).toBe(false);
});

test('"у √4 = 2 рази" is a right answer for the period, and another number is not', () => {
  const t = (end) => scorePage(page('pendulum'), RIGHT.pendulum.replace(/[^.\n]*4 рази[^\n]*/g, '') + `\nпри збільшенні довжини нитки у 4 рази період ${end}.`).missed;
  expect(t('збільшиться у √4 = 2 рази')).not.toContain('x4 length, x2 period');
  expect(t('збільшиться у √4 = 3 рази')).toContain('x4 length, x2 period');
});

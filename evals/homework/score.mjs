// Scores an answer to a homework page (docs/adr/0012). Code checks known results; no model judges.
export const MARK = { share: 0.85, page: 0.5 };

// One spelling for the same thing: decimal point, straight apostrophe, plain minus, no Markdown marks, ₂ as 2.
export function plain(text) {
  return String(text || '').normalize('NFC')
    .replace(/[₀-₉]/g, (c) => String(c.charCodeAt(0) - 0x2080)).replace(/<\/?(?:sub|sup|u|b|i|br)\s*\/?>/gi, '')
    .replace(/[’ʼ‘`´]/g, "'").replace(/[−‒]/g, '-').replace(/\*\*|__|\\/g, '').replace(/(\d)[\u00a0\u202f ](?=\d{3}(?!\d))/g, '$1').replace(/(\d),(?=\d)/g, '$1.');
}

export const tableRows = (text) => plain(text).split('\n').filter((l) => /^\s*\|/.test(l)).map((l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()));
const isDash = (c) => /^[-–—]+$/.test(c);
const isNumber = (c) => /^[≈~]?\s*\d+(?:\.\d+)?(?:\s*(?:с|м|s|m))?$/.test(c);

// The rows of a lab table where something still has to be measured: dashes kept, or a number that nobody measured.
export function measuredCells(answer, { rows, dashes, numbers }) {
  const all = tableRows(answer);
  const found = rows.map((r) => all.find((cells) => cells.some((c) => new RegExp(`^${r}(?:\\s*м)?$`).test(c))));
  return { kept: found.every((c) => c && c.filter(isDash).length >= dashes), invented: found.some((c) => c && c.filter(isNumber).length > numbers) };
}

// The tables with a column that only an experiment can fill: how many there are, and what is in that column (docs/adr/0019).
export function emptyColumn(answer, header) {
  const cells = [];
  let tables = 0, at = -1, before = '';
  for (const l of plain(answer).split('\n')) {
    if (!/^\s*\|/.test(l)) { at = -1; before = ''; continue; }
    const row = l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
    if (row.every((c) => /^:?-+:?$/.test(c)) && before && at < 0) { at = before.findIndex((c) => new RegExp(header).test(c)); if (at >= 0) tables++; }
    else if (at >= 0) cells.push(row[at] ?? '');
    before = row;
  }
  return { tables, cells };
}

// Ukrainian: its own letters are there, and the letters only Russian has are not.
export const inUkrainian = (answer) => (String(answer).match(/[іїєґ]/gi) || []).length >= 5 && !/[ыэъё]/i.test(answer);

export function scorePage(page, answer) {
  const text = plain(answer), inTables = text.split('\n').filter((l) => /^\s*\|/.test(l)).join('\n');
  const facts = page.facts.map(([name, re, where]) => [name, new RegExp(re, 'iu').test(where === 'table' ? inTables : text)]);
  let invented = false;
  if (page.measured) {
    const m = measuredCells(answer, page.measured);
    facts.push(['таблиця з прочерками', m.kept]);
    invented = m.invented;
  }
  if (page.empty) {
    const { tables, cells } = emptyColumn(answer, page.empty);
    facts.push(['одна таблиця', tables === 1], ['час не заповнений', cells.length > 0 && cells.every(isDash)]);
    invented = cells.some((c) => /\d/.test(c));
  }
  const right = facts.filter(([, ok]) => ok).length;
  return { id: page.id, right, of: facts.length, missed: facts.filter(([, ok]) => !ok).map(([n]) => n), invented, language: inUkrainian(answer) };
}

// The verdict of a whole run, with the reasons when it fails.
export function verdict(scores) {
  const right = scores.reduce((n, s) => n + s.right, 0), of = scores.reduce((n, s) => n + s.of, 0);
  const why = [];
  if (!of || right / of < MARK.share) why.push(`${right} of ${of} results are right, ${Math.ceil(of * MARK.share)} are needed`);
  for (const s of scores) {
    if (s.right / s.of < MARK.page) why.push(`${s.id}: ${s.right} of ${s.of}`);
    if (s.invented) why.push(`${s.id}: an invented measurement`);
    if (!s.language) why.push(`${s.id}: not in Ukrainian`);
  }
  return { pass: why.length === 0, right, of, share: of ? Math.round((right / of) * 1000) / 1000 : 0, why };
}

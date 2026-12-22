// Plain facts said about a page that is already made ("My bakery is called Luna Bakery. Sourdough is 6.50 and we open at
// 8:00") change that page with no model call. On 2026-12-22 the free models were all busy, the first page came from a
// ready example, and the first change a visitor asked for ended on "The free AI is busy". Only when every clause is
// understood and matches something on the page: anything else goes to the model as usual, so nothing is guessed.

const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const NAME = "([\\p{Lu}][\\p{L}0-9'’&-]*(?:\\s+[\\p{Lu}][\\p{L}0-9'’&-]*){0,4})";
const TIME = /^(\d{1,2}):?(\d{2})?\s*(am|pm)?$/i;

// "8", "8:00", "8am", "5 pm" -> "8:00", "17:00"
function clock(s) {
  const m = TIME.exec(String(s).trim());
  if (!m) return '';
  let h = Number(m[1]);
  const min = m[2] || '00';
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'pm' ? 12 : 0);
  return h > 23 || Number(min) > 59 ? '' : `${h}:${min}`;
}

// Cut into clauses without breaking a price such as 6.50 or a pair such as "Anna and Luka".
function clauses(task) {
  return String(task).replace(/\s+/g, ' ').trim()
    .split(/(?<!\d)[.!;]+(?!\d)\s*/)
    .flatMap((s) => s.split(/\s+and\s+(?=(?:we|our|it|they)\b)/i))
    .map((s) => s.trim().replace(/[.!]+$/, '')).filter(Boolean);
}

const price = (spec, n) => `${spec.currency || ''}${n.toFixed(2)}`;
const wordsOf = (s) => String(s).toLowerCase().split(/[^\p{L}0-9]+/u).filter((w) => w.length > 2);

// An item the visitor named: every word they used is in the item's name.
function findItem(spec, said) {
  const w = wordsOf(said);
  if (!w.length) return null;
  const hits = spec.sections.flatMap((s) => s.items).filter((it) => { const have = wordsOf(it.name); return w.every((x) => have.some((h) => h === x || h === `${x}s` || x === `${h}s`)); });
  return hits.length === 1 ? hits[0] : null;
}

function menuClause(spec, c) {
  let m = new RegExp(`^(?:my|our|the)?\\s*(?:bakery|shop|caf[eé]|coffee shop|restaurant|business|place)?\\s*(?:is\\s+)?called\\s+${NAME}$`, 'iu').exec(c);
  if (m && !/^(?:it|that|this)\b/i.test(m[1])) { spec.title = m[1].trim(); return true; }
  m = /^(.{2,40}?)\s+(?:is|costs|are|now costs|should be)\s+(?:only\s+)?(?:[€$£]|eur\s*|usd\s*)?(\d+(?:[.,]\d{1,2})?)\s*(?:€|eur|euros?|dollars?|usd|pounds?|£|\$)?$/i.exec(c);
  if (m) { const it = findItem(spec, m[1].replace(/^(?:the|our|a)\s+/i, '')); if (!it) return false; it.price = price(spec, Number(m[2].replace(',', '.'))); return true; }
  m = /^(?:we|our\s+\w+)\s+(open|close)s?\s+(?:every\s+day\s+|daily\s+)?at\s+([\d:]+\s*(?:am|pm)?)$/i.exec(c);
  if (m) {
    const t = clock(m[2]);
    if (!t || !spec.hours?.length) return false;
    let changed = false;
    spec.hours = spec.hours.map((h) => h.replace(/(\d{1,2}:\d{2})\s*([-–])\s*(\d{1,2}:\d{2})/, (all, a, d, b) => { changed = true; return m[1].toLowerCase() === 'open' ? `${t}${d}${b}` : `${a}${d}${t}`; }));
    return changed;
  }
  return false;
}

function eventClause(spec, c) {
  let m = new RegExp(`^(?:we are|we're|i am|i'm)\\s+${NAME}\\s+and\\s+${NAME}(?:,?\\s+(?:and\\s+)?(?:we\\s+are\\s+|we're\\s+)?(?:getting\\s+)?married\\b(.*))?$`, 'iu').exec(c);
  if (m && /^\p{Lu}/u.test(m[1]) && /^\p{Lu}/u.test(m[2])) {
    spec.title = `${m[1].trim()} and ${m[2].trim()} are getting married`;
    const rest = (m[3] || '').trim();
    return rest ? eventClause(spec, `married ${rest}`) : true;
  }
  m = new RegExp(`^(?:we\\s+(?:are|get)\\s+)?married\\s+(?:on\\s+(\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH}(?:\\s+\\d{4})?)|on\\s+${MONTH}\\s+\\d{1,2})?(?:\\s*,?\\s*at\\s+${NAME})?$`, 'iu').exec(c);
  if (m && (m[1] || m[2] || /on\s/i.test(c))) {
    const date = /on\s+(.+?)(?:\s*,?\s+at\s+\p{Lu}.*)?$/iu.exec(c)?.[1];
    const where = /\bat\s+(\p{Lu}.*)$/u.exec(c)?.[1];
    if (date) spec.when = date.trim() + (/·\s*\d{1,2}:\d{2}\s*$/.test(spec.when) ? ` ${/·\s*\d{1,2}:\d{2}\s*$/.exec(spec.when)[0]}` : '');
    if (where) spec.where = where.trim();
    return !!(date || where);
  }
  m = new RegExp(`^(?:the\\s+)?(?:wedding|party|event|ceremony)\\s+is\\s+(?:on\\s+)?(.+?)(?:\\s*,?\\s+at\\s+(\\p{Lu}.*))?$`, 'iu').exec(c);
  if (m && new RegExp(`\\d|${MONTH}`, 'i').test(m[1])) { spec.when = m[1].trim() + (/·\s*\d{1,2}:\d{2}\s*$/.test(spec.when) && !/\d:\d{2}/.test(m[1]) ? ` ${/·\s*\d{1,2}:\d{2}\s*$/.exec(spec.when)[0]}` : ''); if (m[2]) spec.where = m[2].trim(); return true; }
  return false;
}

// The page with the visitor's facts put in, or null when any clause is not understood or finds nothing to change.
export function quickEdit(before, task) {
  if (!before || !['menu', 'event'].includes(before.layout)) return null;
  const parts = clauses(task);
  if (!parts.length || parts.length > 6 || String(task).length > 300) return null;
  const spec = structuredClone(before);
  for (const c of parts) if (!(before.layout === 'menu' ? menuClause(spec, c) : eventClause(spec, c))) return null;
  return JSON.stringify(spec) === JSON.stringify(before) ? null : spec;
}

// What changed, in plain words, for the answer under the page.
export function describeEdit(before, after) {
  const out = [];
  if (before.title !== after.title) out.push(`the name is now ${after.title}`);
  for (const [i, s] of before.sections?.entries?.() || []) for (const [j, it] of s.items.entries()) if (it.price !== after.sections[i].items[j].price) out.push(`${it.name} is ${after.sections[i].items[j].price}`);
  if (JSON.stringify(before.hours) !== JSON.stringify(after.hours)) out.push(`the hours are ${after.hours.join(', ')}`);
  if (before.when !== after.when && after.when) out.push(`the date is ${after.when}`);
  if (before.where !== after.where && after.where) out.push(`the place is ${after.where}`);
  return out;
}

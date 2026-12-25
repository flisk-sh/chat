// The day a request is about ("a party on 20 December"), to say when a published page ends before it (docs/adr/0024, #802).
// The browser knows the names of the months, so this reads all the languages of chat.
const LANGS = ['en', 'uk', 'ja', 'zh', 'hi', 'de', 'ar', 'ar-LB', 'fr', 'es', 'nl', 'da', 'tr'];
const DAY = 86400_000;
export const PAGE_DAYS = 7;

let table = null;
function months() {
  if (table) return table;
  const seen = new Map();
  for (const lang of LANGS) {
    for (let m = 0; m < 12; m++) {
      const at = new Date(Date.UTC(2026, m, 15));
      for (const style of ['long', 'short']) {
        for (const options of [{month: style}, {month: style, day: 'numeric'}]) {
          let name = '';
          try { name = new Intl.DateTimeFormat(lang, {...options, timeZone: 'UTC'}).formatToParts(at).find((p) => p.type === 'month')?.value || ''; } catch { /* a browser without this language */ }
          name = name.toLowerCase().replace(/\.$/, '');
          if (name.length < 3 || /\d/.test(name)) continue;
          seen.set(name, seen.has(name) && seen.get(name) !== m ? -1 : m); // the same word for two months: not used
        }
      }
    }
  }
  const names = [...seen].filter(([, m]) => m >= 0).sort((a, b) => b[0].length - a[0].length);
  const any = names.map(([n]) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  table = {
    of: new Map(names),
    dayFirst: new RegExp(`(?<![\\d.:])(\\d{1,2})(?:st|nd|rd|th|er|\\.|º)?\\s+(?:(?:of|de|من)\\s+)?(${any})(?![\\p{L}\\p{M}])\\.?,?(?:\\s+(?:de\\s+)?(20\\d\\d))?`, 'giu'),
    monthFirst: new RegExp(`(?<![\\p{L}\\p{M}])(${any})\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?(?![\\d:])(?:,?\\s+(20\\d\\d))?`, 'giu'),
  };
  return table;
}

const digits = (s) => s.replace(/[٠-٩]/g, (c) => c.charCodeAt(0) - 0x660).replace(/[०-९]/g, (c) => c.charCodeAt(0) - 0x966);

// The last day named in the text that is still to come, as a Date at its start, or null. Without a year: the next one, when it is less than 200 days away.
export function eventDay(text, now = Date.now()) {
  const said = digits(String(text || '').slice(0, 20000)), found = [];
  const today = new Date(now);
  const add = (y, m, d) => {
    const at = (year) => { const t = new Date(year, m, d); return t.getMonth() === m && t.getDate() === d ? t : null; };
    let day = y ? at(Number(y)) : at(today.getFullYear());
    if (!y && day && day.getTime() + DAY <= now) day = at(today.getFullYear() + 1);
    if (day && day.getTime() > now && (y || day.getTime() - now < 200 * DAY)) found.push(day);
  };
  const {of, dayFirst, monthFirst} = months();
  for (const m of said.matchAll(/(?<!\d)(20\d\d)-(\d{1,2})-(\d{1,2})(?!\d)/g)) add(m[1], m[2] - 1, Number(m[3]));
  for (const m of said.matchAll(/(?<![\d.])(\d{1,2})\.(\d{1,2})\.(20\d\d)(?!\d)/g)) add(m[3], m[2] - 1, Number(m[1]));
  // 12/05/2026 is May in one country and December in another: read only when one of the numbers cannot be a month.
  for (const m of said.matchAll(/(?<![\d/])(\d{1,2})\/(\d{1,2})\/(20\d\d)(?!\d)/g)) {
    if (m[1] > 12 || m[1] === m[2]) add(m[3], m[2] - 1, Number(m[1])); else if (m[2] > 12) add(m[3], m[1] - 1, Number(m[2]));
  }
  for (const m of said.matchAll(/(?:(20\d\d)\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]/g)) add(m[1], m[2] - 1, Number(m[3]));
  for (const m of said.matchAll(dayFirst)) add(m[3], of.get(m[2].toLowerCase()), Number(m[1]));
  for (const m of said.matchAll(monthFirst)) add(m[3], of.get(m[1].toLowerCase()), Number(m[2]));
  return found.length ? new Date(Math.max(...found)) : null;
}

// The day, when a page that ends at `until` (a time in ms, or null for no end) is gone before the day is over.
export const endsBefore = (day, until) => (day && until !== null && until < day.getTime() + DAY ? day : null);

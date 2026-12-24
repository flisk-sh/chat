// The words of an answer as the model laid them out (docs/DESIGN.md). Markdown joins two lines that have no empty line between them, so
// ten steps of a calculation became one grey block. And a short cell of a table is one thing: "10…15" or "≥ 50 см" never breaks in two.
const BLOCK = /^\s*(?:[-*+]\s|\d{1,3}[.)]\s|#{1,6}\s|>|\||```|~~~|<|[-=*_]{3,}\s*$)/;
const FENCE = /^\s*(?:```|~~~)/;
const SHORT = 14;
const cell = (c) => {
  const t = c.trim();
  if (!t || t.length > SHORT || /^:?-+:?$/.test(t)) return c;
  return ` ${t.replaceAll(' ', '\u00a0').replace(/…|\.{3}/g, '\u2060$&\u2060')} `;
};
const indent = (l) => l.length - l.trimStart().length;

export function keepLines(text) {
  const lines = String(text || '').split('\n');
  let code = false, list = false;
  return lines.map((l, i) => {
    if (FENCE.test(l)) { code = !code; return l; }
    if (code) return l;
    if (/^\s*\|/.test(l)) return l.includes('`') || l.includes('\\|') ? l : l.split('|').map(cell).join('|');
    const next = lines[i + 1];
    if (l && !/^\s/.test(l)) list = /^(?:[-*+]|\d{1,3}[.)])\s/.test(l);
    // A heading ends by itself. Four spaces are code, but under a point of a list they are the steps of that point.
    if (!l.trim() || /^\s*#{1,6}\s/.test(l) || (!list && indent(l) >= 4) || next === undefined || !next.trim() || BLOCK.test(next) || / {2}$|\\$/.test(l)) return l;
    return `${l}  `;
  }).join('\n');
}

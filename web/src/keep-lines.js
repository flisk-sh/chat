// The words of an answer as the model laid them out (docs/DESIGN.md). Markdown joins two lines that have no empty line between them, so
// ten steps of a calculation became one grey block. And a short cell of a table is one thing: "10…15" or "≥ 50 см" never breaks in two.
const BLOCK = /^\s*(?:[-*+]\s|\d{1,3}[.)]\s|#{1,6}\s|>|\||```|~~~|<|[-=*_]{3,}\s*$)/;
const FENCE = /^\s*(?:```|~~~)/;
const SHORT = 14;
const cell = (c) => (c.trim().length <= SHORT && !/^\s*:?-+:?\s*$/.test(c) ? c.replace(/^(\s*)(.*?)(\s*)$/, (_, a, t, z) => a + t.replace(/ /g, '\u00a0').replace(/\s*(…|\.{3})\s*/g, '\u2060$1\u2060') + z) : c);

export function keepLines(text) {
  const lines = String(text || '').split('\n');
  let code = false;
  return lines.map((l, i) => {
    if (FENCE.test(l)) { code = !code; return l; }
    if (code) return l;
    if (/^\s*\|/.test(l)) return l.includes('`') || l.includes('\\|') ? l : l.split('|').map(cell).join('|');
    const next = lines[i + 1];
    // A heading ends by itself, and an indented block of four spaces is code.
    if (!l.trim() || /^\s*#{1,6}\s/.test(l) || /^ {4}\S/.test(l) || next === undefined || !next.trim() || BLOCK.test(next) || / {2}$|\\$/.test(l)) return l;
    return `${l}  `;
  }).join('\n');
}

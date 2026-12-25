// Markdown as the words a person reads, for Copy and Quote. Code, in a block or in a line, stays exactly as it is written:
// taking every * _ # > out of the text turned `max_tokens` into maxtokens and broke copied programs.
const FENCE = /^\s*(`{3,}|~{3,})(.*)$/;
const STARS = /(\*{1,3})([^\s*](?:[^*]*[^\s*])?)\1/g;
const LINES = /(^|[^\p{L}\p{N}_])(_{1,3})([^\s_](?:[^_]*[^\s_])?)\2(?![\p{L}\p{N}_])/gu;

function plainLine(line) {
  const code = [];
  const s = line
    .replace(/^\s{0,3}(?:>\s?)+/, '')
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/`([^`]*)`/g, (_, c) => { code.push(c); return '\u0000'; })
    .replace(/\[([^\][]*)\]\((?:[^()]|\([^()]*\)){0,2000}\)/g, '$1')
    .replace(STARS, '$2').replace(STARS, '$2') // twice: *soft* inside **bold**
    .replace(LINES, '$1$3');
  return s.replace(/\u0000/g, () => code.shift() ?? '');
}

export function plainText(markdown) {
  const out = [];
  let fence = '';
  for (const line of String(markdown ?? '').replace(/\u0000/g, '').split('\n')) {
    const m = FENCE.exec(line);
    if (fence) {
      if (m && m[1].startsWith(fence) && !m[2].trim()) fence = ''; else out.push(line);
    } else if (m && !(m[1][0] === '`' && m[2].includes('`'))) fence = m[1];
    else out.push(plainLine(line));
  }
  return out.join('\n');
}

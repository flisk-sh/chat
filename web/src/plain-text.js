// Markdown as the words a person reads, for Copy and Quote. Code, in a block or in a line, stays exactly as it is written:
// taking every * _ # > out of the text turned `max_tokens` into maxtokens and broke copied programs.
const FENCE = /^(?:`{3,}|~{3,})/;
const HOLE = '\uE000'; // a private character: it stands for a piece of code while the marks around it are taken out
const STARS = /(\*{1,3})([^\s*](?:[^*]*[^\s*])?)\1/g;
const LINES = /(^|[^\p{L}\p{N}_])(_{1,3})([^\s_](?:[^_]*[^\s_])?)\2(?![\p{L}\p{N}_])/gu;

function plainLine(line) {
  const code = [];
  const s = line
    .replace(/^\s{0,3}(?:>\s?)+/, '')
    .replace(/^\s{0,3}#{1,6}\s+/, '')
    .replace(/`([^`]*)`/g, (_, c) => { code.push(c); return HOLE; })
    .replace(/\[([^\][]*)\]\((?:[^()]|\([^()]*\)){0,2000}\)/g, '$1')
    .replace(STARS, '$2').replace(STARS, '$2') // twice: *soft* inside **bold**
    .replace(LINES, '$1$3');
  return s.replaceAll(HOLE, () => code.shift() ?? '');
}

export function plainText(markdown) {
  const out = [];
  let fence = '';
  for (const line of String(markdown ?? '').replaceAll(HOLE, '').split('\n')) {
    const text = line.trim(), marks = FENCE.exec(text)?.[0] ?? '', after = text.slice(marks.length);
    if (fence) {
      if (marks.startsWith(fence) && !after) fence = ''; else out.push(line);
    } else if (marks && !(marks[0] === '`' && after.includes('`'))) fence = marks;
    else out.push(plainLine(line));
  }
  return out.join('\n');
}

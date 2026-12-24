// PDF text and photo checks for OCR. The "read the text" phrase parser is in flisk-connectors/client/ocr.js.
export const isPdfFile = (f) => f?.type === 'application/pdf' || /\.pdf$/i.test(f?.name || f?.path || '');
export const isPhotoFile = (f) => !!f?.image || /^image\/(png|jpeg|jpg|webp|gif)$/i.test(String(f?.type || '')) || /\.(png|jpe?g|webp|gif)$/i.test(f?.name || f?.path || '');

function toBytes(input) {
  if (input instanceof Uint8Array) return input;
  if (typeof input !== 'string' || !input) return new Uint8Array(0);
  try {
    const bin = atob(input.replace(/\s+/g, ''));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return new Uint8Array(0);
  }
}

function decodeLatin1(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return s;
}

async function inflateFlate(bytes) {
  if (typeof DecompressionStream === 'undefined') return null;
  for (const fmt of ['deflate', 'deflate-raw']) {
    try {
      const ds = new DecompressionStream(fmt);
      const w = ds.writable.getWriter();
      w.write(bytes).catch(() => {});
      w.close().catch(() => {});
      const buf = await new Response(ds.readable).arrayBuffer();
      return new Uint8Array(buf);
    } catch { /* try next format */ }
  }
  return null;
}

function unescapePdfLiteral(raw) {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i];
    if (c !== '\\') { out += c; continue; }
    const n = raw[++i];
    if (n === undefined) break;
    if (n === 'n') out += '\n';
    else if (n === 'r') out += '\r';
    else if (n === 't') out += '\t';
    else if (n === 'b') out += '\b';
    else if (n === 'f') out += '\f';
    else if (n === '\r') { if (raw[i + 1] === '\n') i++; }
    else if (n === '\n') { /* line continuation */ }
    else if (/[0-7]/.test(n)) {
      let oct = n;
      for (let k = 0; k < 2 && /[0-7]/.test(raw[i + 1] || ''); k++) oct += raw[++i];
      out += String.fromCharCode(Number.parseInt(oct, 8));
    } else {
      out += n;
    }
  }
  return out;
}

function decodePdfHex(hex) {
  const clean = hex.replace(/[^0-9A-Fa-f]/g, '');
  if (!clean) return '';
  const even = clean.length % 2 ? clean + '0' : clean;
  if (/^feff/i.test(even) && even.length >= 8) {
    let out = '';
    for (let i = 4; i + 3 < even.length; i += 4) out += String.fromCharCode(Number.parseInt(even.slice(i, i + 4), 16));
    return out;
  }
  let out = '';
  for (let i = 0; i < even.length; i += 2) {
    const code = Number.parseInt(even.slice(i, i + 2), 16);
    if (code >= 32 || code === 9 || code === 10 || code === 13) out += String.fromCharCode(code);
  }
  return out;
}

// The BT ... ET blocks, or everything when there is none. Two searches that only move forward: one pattern for both reads to the end
// of the file again for each BT that is never closed.
function textBlocks(content) {
  const begin = /\bBT\b/g, end = /\bET\b/g, out = [];
  for (let b; (b = begin.exec(content)); begin.lastIndex = end.lastIndex) {
    end.lastIndex = begin.lastIndex;
    if (!end.exec(content)) break;
    out.push(content.slice(b.index, end.lastIndex));
  }
  return out.length ? out : [content];
}

// Extracts readable text tokens from BT ... ET content stream blocks.
function textFromStream(content) {
  const lines = [];
  const blocks = textBlocks(content);
  for (const blk of blocks) {
    if (!/\b(?:Tj|TJ|['"])\b|\)\s*['"]/.test(blk)) continue;
    let cur = '';
    const lastHex = blk.lastIndexOf('>');
    for (let i = 0; i < blk.length; i++) {
      const ch = blk[i];
      if (ch === '(') {
        let depth = 1, raw = '';
        for (i++; i < blk.length && depth > 0; i++) {
          const c = blk[i];
          if (c === '\\') { raw += c + (blk[i + 1] || ''); i++; continue; }
          if (c === '(') depth++;
          else if (c === ')' && --depth === 0) break;
          raw += c;
        }
        cur += unescapePdfLiteral(raw);
      } else if (ch === '<' && blk[i + 1] !== '<') {
        if (lastHex > i) {
          const end = blk.indexOf('>', i + 1);
          cur += decodePdfHex(blk.slice(i + 1, end));
          i = end;
        }
      } else if ((ch === 'T' && (blk[i + 1] === 'd' || blk[i + 1] === 'D' || blk[i + 1] === '*')) || (ch === '\n' && cur)) {
        if (cur.trim()) { lines.push(cur.trim()); cur = ''; }
      }
    }
    if (cur.trim()) lines.push(cur.trim());
  }
  return lines.join('\n').replace(/[^\S\n]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

// Every "<<dict>> stream ... endstream" of the file, in order. The file is a person's upload of up to 5 MB, so each search goes on from
// where the last one ended and stops when a part is missing: one pattern for the whole took 1.8 s on 12 KB of "<<>>stream" lines.
export function* pdfStreams(raw) {
  const head = />>\s*stream\r?\n/g;
  for (let at = 0; ;) {
    const open = raw.indexOf('<<', at);
    if (open < 0) return;
    head.lastIndex = open + 2;
    const h = head.exec(raw);
    if (!h) return;
    const start = head.lastIndex, stop = raw.indexOf('endstream', start);
    if (stop < 0) return;
    // The line break before "endstream" is not part of the stream.
    let end = stop;
    if (end > start && raw[end - 1] === '\n') end--;
    if (end > start && raw[end - 1] === '\r') end--;
    yield { dict: raw.slice(open + 2, h.index), start, end };
    at = stop + 'endstream'.length;
  }
}

export async function extractPdfText(input) {
  const bytes = toBytes(input);
  if (!bytes.length) return '';
  const raw = decodeLatin1(bytes);
  if (!raw.startsWith('%PDF-')) return '';
  const parts = [];
  for (const { dict, start, end } of pdfStreams(raw)) {
    let textStream = raw.slice(start, end);
    if (/\/FlateDecode\b/.test(dict)) {
      const inflated = await inflateFlate(bytes.subarray(start, end));
      if (!inflated) continue;
      textStream = decodeLatin1(inflated);
    }
    const extracted = textFromStream(textStream);
    if (extracted) parts.push(extracted);
  }
  return parts.join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

// Plugins studio.split-pdf, studio.reorder-pdf and studio.photo-to-pdf: new PDFs made in the browser, no file is uploaded.
// The result is written from the start with only what the kept pages use, so a deleted page is really gone from the file.
import {entryOf, findStreamBounds, inflateBytes, inspectPdf, parseArrayItems, parseDictEntries, parseRef, readTokenEnd, skipWs} from './sign-pdf.js';

const enc = new TextEncoder();
const ascii = (bytes) => { let s = ''; for (const b of bytes) s += String.fromCharCode(b); return s; };

export const LOCKED = 'This PDF is locked with a password. Unlock it first, then try again.';

export async function readPages(input) {
  try { return await inspectPdf(input); }
  catch (e) { throw /^Encrypted/.test(e?.message) ? new Error(LOCKED) : e; }
}

// "2-4, 7" -> [2, 3, 4, 7]. null when it is not a list of pages of this document.
export function pageList(text, count) {
  const out = [];
  for (const part of String(text || '').split(/[,;]/).map((x) => x.trim()).filter(Boolean)) {
    const m = part.match(/^(\d{1,6})(?:\s*[-–]\s*(\d{1,6}))?$/);
    const from = m && Number(m[1]), to = m && Number(m[2] || m[1]);
    if (!m || from < 1 || to < from || to > count) return null;
    for (let n = from; n <= to; n++) if (!out.includes(n)) out.push(n);
  }
  return out.length ? out : null;
}

// The objects a value points to. Text in ( ) or < > is passed over: "(see 3 0 R)" points to nothing.
function refsIn(bytes) {
  const refs = [];
  let nums = [];
  let i = skipWs(bytes, 0);
  while (i < bytes.length) {
    const b = bytes[i];
    if (b === 91 || b === 93 || (b === 60 && bytes[i + 1] === 60) || (b === 62 && bytes[i + 1] === 62)) { i = skipWs(bytes, i + (b === 91 || b === 93 ? 1 : 2)); nums = []; continue; }
    const end = readTokenEnd(bytes, i);
    if (end <= i) { i = skipWs(bytes, i + 1); nums = []; continue; }
    const word = b >= 48 && b <= 57 || b === 82 ? ascii(bytes.subarray(i, end)) : '';
    if (word === 'R' && nums.length >= 2) refs.push(nums.at(-2));
    nums = /^\d+$/.test(word) ? [...nums.slice(-1), Number(word)] : [];
    i = skipWs(bytes, end);
  }
  return refs;
}

// One object as it stands in the file: {value, stream} in bytes, or null.
async function readObject(info, id) {
  const loc = info.xrefMap.get(id), bytes = info.rawBytes;
  if (!loc) return null;
  if (loc.type === 2) { const value = await info.readObjectDict.packed(loc); return value && {value, stream: null}; }
  const head = ascii(bytes.subarray(loc.offset, loc.offset + 64)).match(/^\s*(\d+)\s+(\d+)\s+obj\b/);
  if (!head || Number(head[1]) !== id) return null;
  const start = skipWs(bytes, loc.offset + head[0].length);
  let end = readTokenEnd(bytes, start);
  const more = ascii(bytes.subarray(start, Math.min(bytes.length, start + 64))).match(/^\d+\s+\d+\s+R\b/); // an object that is only "5 0 R"
  if (more) end = start + more[0].length;
  const value = bytes.subarray(start, end);
  const from = findStreamBounds(bytes, end);
  const gen = Number(head[2]);
  if (from === null) return {value, stream: null, gen};
  const dict = parseDictEntries(value, 0);
  const raw = entryOf(dict, 'Length')?.raw.trim() || '';
  const far = parseRef(raw);
  let size = far ? Number(ascii((await readObject(info, far))?.value || [])) : Number(raw);
  const closes = (n) => /^\s*endstream/.test(ascii(bytes.subarray(from + n, from + n + 16)));
  if (!Number.isInteger(size) || size < 0 || !closes(size)) {
    size = 0;
    while (from + size < bytes.length && !(bytes[from + size] === 101 && closes(size))) size++;
    if (from + size >= bytes.length) throw new Error('Could not read the PDF structure.');
  }
  return {value, stream: bytes.subarray(from, from + size), gen};
}

// gens: the second number of an object whose number was used before. References to it carry that number, so it stays.
function writePdf(objects, rootId, gens = new Map()) {
  const chunks = [Uint8Array.from([...enc.encode('%PDF-1.7\n%'), 226, 227, 207, 211, 10])];
  let at = chunks[0].length;
  const put = (...parts) => { for (const p of parts) { const b = typeof p === 'string' ? enc.encode(p) : p; chunks.push(b); at += b.length; } };
  const ids = [...objects.keys()].sort((a, b) => a - b), size = ids.at(-1) + 1, offsets = new Map();
  for (const id of ids) { offsets.set(id, at); put(`${id} ${gens.get(id) || 0} obj\n`, ...objects.get(id), '\nendobj\n'); }
  const table = at;
  let rows = `xref\n0 ${size}\n`;
  for (let id = 0; id < size; id++) rows += offsets.has(id) ? String(offsets.get(id)).padStart(10, '0') + ` ${String(gens.get(id) || 0).padStart(5, '0')} n \n` : '0000000000 65535 f \n';
  put(rows, `trailer\n<< /Size ${size} /Root ${rootId} 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(at);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  return out;
}

const valueOf = ({dict, sourceBytes}, key) => { const e = entryOf(dict, key); return e && sourceBytes.subarray(e.valStart, e.valEnd); };
function joined(parts) {
  const list = [parts].flat(9).map((p) => (typeof p === 'string' ? enc.encode(p) : p));
  const out = new Uint8Array(list.reduce((n, b) => n + b.length, 0));
  let at = 0;
  for (const b of list) { out.set(b, at); at += b.length; }
  return out;
}

// What a page draws, as text, or null when it is packed in a way this file does not read.
async function drawn(info, contents) {
  const far = parseRef(ascii(contents));
  const list = far ? [far] : (parseArrayItems(contents, 0) || []).map(parseRef);
  let text = '';
  for (const id of list) {
    const got = id && await readObject(info, id);
    if (!got) return null;
    if (!got.stream) { // the list itself is an object of its own
      const inner = far && await drawn(info, got.value);
      if (typeof inner !== 'string') return null;
      text += inner; continue;
    }
    const dict = parseDictEntries(got.value, 0), filter = (entryOf(dict, 'Filter')?.raw || '').replace(/[[\]\s]/g, '');
    if (filter && filter !== '/FlateDecode' || entryOf(dict, 'DecodeParms')) return null;
    try { text += ascii(filter ? await inflateBytes(got.stream) : got.stream) + '\n'; } catch { return null; }
  }
  return text;
}

// Many programs give every page one shared list of pictures. A page keeps only the ones it draws, or the pictures of a page
// that was taken out would still be in the file.
async function usedOnly(info, resources, contents) {
  const open = async (raw) => { const far = parseRef(ascii(raw)); return far ? info.readObjectDict(far) : {dict: parseDictEntries(raw, 0), sourceBytes: raw}; };
  const all = await open(resources), raw = all?.dict && valueOf(all, 'XObject'), pictures = raw && await open(raw);
  if (!pictures?.dict) return resources;
  const text = contents ? await drawn(info, contents) : '';
  if (text === null) return resources;
  const plain = (s) => s.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(Number.parseInt(h, 16)));
  const names = new Set([...text.matchAll(/\/([^\s()<>[\]{}/%]+)/g)].map((m) => plain(m[1])));
  const kept = pictures.dict.entries.filter((e) => names.has(plain(e.key)));
  // A drawing without a list of its own uses the page's list, by names that stand inside the drawing.
  for (const e of kept) {
    const {dict} = (parseRef(e.raw) && await info.readObjectDict(parseRef(e.raw))) || {};
    if (entryOf(dict, 'Subtype')?.raw.trim() === '/Form' && !entryOf(dict, 'Resources')) return resources;
  }
  return joined(dictParts(all.dict.entries.map((e) => [e.key, e.key === 'XObject'
    ? dictParts(kept.map((k) => [k.key, pictures.sourceBytes.subarray(k.valStart, k.valEnd)]))
    : all.sourceBytes.subarray(e.valStart, e.valEnd)])));
}

const dictParts = (rows) => ['<<', ...rows.flatMap(([key, value]) => [`\n/${key} `, value]), '\n>>'];

// A new PDF with these pages (numbers from 1) in this order.
export async function pickPages(input, order) {
  const info = input?.xrefMap ? input : await readPages(input);
  const picked = [...new Set(order)].map((n) => info.pages[n - 1]).filter(Boolean);
  if (!picked.length) throw new Error('Choose at least one page.');
  const annotsOf = async (page) => {
    let raw = valueOf(page, 'Annots');
    const far = raw && parseRef(ascii(raw));
    if (far) raw = (await readObject(info, far))?.value;
    return raw ? (parseArrayItems(raw, 0) || []).map(parseRef).filter(Boolean) : [];
  };

  // Pages that go, and the notes and form fields on them, must not come back through a link from a page that stays.
  const kept = new Set(picked.map((p) => p.objNum)), keptNotes = [], gone = new Set();
  for (const p of picked) keptNotes.push(...await annotsOf(p));
  for (const p of info.pages) if (!kept.has(p.objNum)) { gone.add(p.objNum); for (const id of await annotsOf(p)) if (!keptNotes.includes(id)) gone.add(id); }

  const objects = new Map(), gens = new Map(), todo = [];
  const refTo = (id) => `${id} ${gens.get(id) || 0} R`;
  const need = (bytes) => { for (const id of refsIn(bytes)) todo.push(id); };
  let next = Math.max(info.size, ...info.xrefMap.keys()) + 1;
  const treeId = next++, rootId = next++;
  for (const p of picked) {
    gens.set(p.objNum, (await readObject(info, p.objNum))?.gen || 0);
    const own = p.dict.entries.filter((e) => !['Parent', 'B', 'StructParents'].includes(e.key)).map((e) => [e.key, p.sourceBytes.subarray(e.valStart, e.valEnd)]);
    const has = (key) => own.some(([k]) => k === key);
    if (!has('MediaBox')) own.push(['MediaBox', enc.encode(`[${p.mediaBox.join(' ')}]`)]);
    if (!has('CropBox') && p.cropBox) own.push(['CropBox', enc.encode(`[${p.cropBox.join(' ')}]`)]);
    if (!has('Rotate') && p.rotate) own.push(['Rotate', enc.encode(String(p.rotate))]);
    if (!has('Resources') && p.inheritedResources) { const {entry, sourceBytes} = p.inheritedResources; own.push(['Resources', sourceBytes.subarray(entry.valStart, entry.valEnd)]); }
    const at = own.findIndex(([k]) => k === 'Resources');
    if (at >= 0) own[at][1] = await usedOnly(info, own[at][1], valueOf(p, 'Contents'));
    own.forEach(([, value]) => need(value));
    objects.set(p.objNum, dictParts([['Parent', `${treeId} 0 R`], ...own]));
  }

  const root = [['Type', '/Catalog'], ['Pages', `${treeId} 0 R`]];
  // Which layers are hidden: without it a hidden layer would show.
  const layers = valueOf(info.root, 'OCProperties');
  if (layers) { need(layers); root.push(['OCProperties', layers]); }
  // A filled form shows its answers in every reader only when the document still lists its fields.
  const formRaw = valueOf(info.root, 'AcroForm');
  const form = formRaw && (parseRef(ascii(formRaw)) ? await info.readObjectDict(parseRef(ascii(formRaw))) : {dict: parseDictEntries(formRaw, 0), sourceBytes: formRaw});
  if (form?.dict) {
    const fields = new Set(), chain = new Set(keptNotes);
    for (const id of keptNotes) {
      let top = id, node = await info.readObjectDict(id);
      if (entryOf(node?.dict, 'Subtype')?.raw.trim() !== '/Widget') continue;
      for (let i = 0; i < 32; i++) { const up = parseRef(entryOf(node?.dict, 'Parent')?.raw); if (!up) break; top = up; chain.add(up); node = await info.readObjectDict(up); }
      fields.add(top);
    }
    // A field can have answers on several pages: the ones on pages that go must go too.
    for (const id of chain) {
      let kids = valueOf((await info.readObjectDict(id)) || {}, 'Kids');
      if (kids && parseRef(ascii(kids))) kids = (await readObject(info, parseRef(ascii(kids))))?.value;
      for (const kid of kids ? parseArrayItems(kids, 0) || [] : []) if (parseRef(kid) && !chain.has(parseRef(kid))) gone.add(parseRef(kid));
    }
    if (fields.size) {
      for (const id of fields) gens.set(id, (await readObject(info, id))?.gen || 0);
      const rest = form.dict.entries.filter((e) => !['Fields', 'XFA', 'CO'].includes(e.key)).map((e) => [e.key, form.sourceBytes.subarray(e.valStart, e.valEnd)]);
      rest.forEach(([, value]) => need(value));
      todo.push(...fields);
      const formId = next++;
      objects.set(formId, dictParts([['Fields', `[${[...fields].map(refTo).join(' ')}]`], ...rest]));
      root.push(['AcroForm', `${formId} 0 R`]);
    }
  }

  while (todo.length) {
    const id = todo.pop();
    if (objects.has(id) || gone.has(id)) continue;
    const got = await readObject(info, id);
    if (!got) continue; // a reference to nothing stays one: readers take it as empty
    if (entryOf(parseDictEntries(got.value, 0), 'Type')?.raw.trim() === '/Pages') continue;
    gens.set(id, got.gen || 0);
    need(got.value);
    // The length is written into the object, because the number it pointed to may have been wrong.
    const {value} = got;
    if (got.stream) {
      const e = entryOf(parseDictEntries(value, 0), 'Length');
      objects.set(id, e ? [value.subarray(0, e.valStart), String(got.stream.length), value.subarray(e.valEnd), '\nstream\n', got.stream, '\nendstream'] : [value, '\nstream\n', got.stream, '\nendstream']);
    } else objects.set(id, [value]);
  }
  objects.set(treeId, [`<< /Type /Pages /Count ${picked.length} /Kids [${picked.map((p) => refTo(p.objNum)).join(' ')}] >>`]);
  objects.set(rootId, dictParts(root));
  return writePdf(objects, rootId, gens);
}

const A4 = [595.28, 841.89];

// photos: [{bytes, width, height}], JPEG bytes. One page each: A4 turned to fit the photo, or a page as large as the photo.
export function photosToPdf(photos, {paper = 'a4'} = {}) {
  if (!photos.length) throw new Error('Choose at least one photo.');
  const objects = new Map(), kids = [];
  photos.forEach(({bytes, width, height}, i) => {
    const [page, content, image] = [3 + i * 3, 4 + i * 3, 5 + i * 3];
    const [w, h] = paper === 'a4' ? (width > height ? [A4[1], A4[0]] : A4) : [width * 0.75, height * 0.75];
    const edge = paper === 'a4' ? 24 : 0;
    const k = Math.min((w - 2 * edge) / width, (h - 2 * edge) / height);
    const draw = `q ${(width * k).toFixed(2)} 0 0 ${(height * k).toFixed(2)} ${((w - width * k) / 2).toFixed(2)} ${((h - height * k) / 2).toFixed(2)} cm /Photo Do Q`;
    kids.push(`${page} 0 R`);
    objects.set(page, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}] /Resources << /XObject << /Photo ${image} 0 R >> >> /Contents ${content} 0 R >>`]);
    objects.set(content, [`<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`]);
    objects.set(image, [`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${bytes.length} >>\nstream\n`, bytes, '\nendstream']);
  });
  objects.set(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  objects.set(2, [`<< /Type /Pages /Count ${kids.length} /Kids [${kids.join(' ')}] >>`]);
  return writePdf(objects, 1);
}

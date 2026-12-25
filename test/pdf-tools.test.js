// Photo to PDF, split and reorder (web/src/pdf-pages.js, web/src/PdfTools.jsx): everything happens in the browser.
import { describe, expect, test } from 'bun:test';
import { deflateSync } from 'node:zlib';
import { inspectPdf } from '../web/src/sign-pdf.js';
import { LOCKED, pageList, photosToPdf, pickPages } from '../web/src/pdf-pages.js';
import { pdfJob } from '../web/src/pdf-commands.js';
import { PLUGINS, opensStudio, pickPlugin } from '../web/src/Plugins.jsx';

const bin = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const text = (b) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return s; };

function pdf(bodies, trailer = '') {
  let out = '%PDF-1.4\n';
  const at = [];
  bodies.forEach((body, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${body}\nendobj\n`; });
  const table = out.length;
  out += `xref\n0 ${bodies.length + 1}\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}`;
  return bin(`${out}trailer\n<< /Size ${bodies.length + 1} /Root 1 0 R ${trailer} >>\nstartxref\n${table}\n%%EOF\n`);
}
const stream = (s, length = s.length) => `<< /Length ${length} >>\nstream\n${s}\nendstream`;

// Three pages. Page 1 links to page 2; pages 1 and 2 each have a filled form field; the resources, the size and the turn are inherited.
const FILE = pdf([
  '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [9 0 R 10 0 R] /DA (/F1 0 Tf) >> /OCProperties << /D << /OFF [13 0 R] >> /OCGs [13 0 R] >> >>',
  '<< /Type /Pages /Kids [3 0 R 4 0 R 5 0 R] /Count 3 /MediaBox [0 0 300 400] /CropBox [10 10 290 390] /Rotate 90 /Resources << /Font << /F1 12 0 R >> >> >>',
  '<< /Type /Page /Parent 2 0 R /Contents 6 0 R /Annots [9 0 R 11 0 R] >>',
  '<< /Type /Page /Parent 2 0 R /Contents 7 0 R /Annots [10 0 R] >>',
  '<< /Type /Page /Parent 2 0 R /Contents 8 0 R /MediaBox [0 0 100 100] >>',
  stream('(first \x80\xe9) Tj', '14 0 R'),
  stream('(SECRET) Tj'),
  stream('(third) Tj endstrea', 3), // a wrong length
  '<< /Type /Annot /Subtype /Widget /FT /Tx /T (a) /V (KEEP) /P 3 0 R >>',
  '<< /Type /Annot /Subtype /Widget /FT /Tx /T (b) /V (PRIVATE) /P 4 0 R >>',
  '<< /Type /Annot /Subtype /Link /Contents (see 7 0 R) /Dest [4 0 R /Fit] >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  '<< /Type /OCG /Name (Hidden) >>',
  '13',
]);

describe('a new PDF from some pages of another', () => {
  test('keeps the order asked for, what the pages inherit, and every byte of their text', async () => {
    const out = await pickPages(FILE, [3, 1]);
    const info = await inspectPdf(out);
    expect(info.pages.map((p) => [p.mediaBox, p.cropBox, p.rotate])).toEqual([[[0, 0, 100, 100], [10, 10, 290, 390], 90], [[0, 0, 300, 400], [10, 10, 290, 390], 90]]);
    const s = text(out);
    expect(s).toContain('(first \x80\xe9)');
    expect(s).toMatch(/\(third\) Tj endstrea\n+endstream/);
    expect(s).toContain('/BaseFont /Helvetica');
    expect(s).toContain('/OFF [13 0 R]');
  });

  test('a page that is taken out is gone from the file, with its fields, and the kept field stays filled', async () => {
    const s = text(await pickPages(FILE, [1, 3]));
    expect(s).not.toContain('SECRET');
    expect(s).not.toContain('PRIVATE');
    expect(s).toContain('(KEEP)');
    expect(s).toMatch(/\/Fields \[9 0 R\]/);
  });

  test('reads packed objects, and a result can be split again', async () => {
    const packed = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 50 60] >>', '<< /Type /Page /Parent 2 0 R /UserUnit 1 >>', '<< /Type /Page /Parent 2 0 R /UserUnit 2 >>'];
    let head = '', body = '';
    packed.forEach((o, i) => { head += `${i + 1} ${body.length} `; body += o + ' '; });
    const zip = text(deflateSync(bin(head + body)));
    const start = '%PDF-1.5\n', five = `5 0 obj\n<< /Type /ObjStm /N 4 /First ${head.length} /Filter /FlateDecode /Length ${zip.length} >>\nstream\n${zip}\nendstream\nendobj\n`;
    const at = start.length + five.length;
    const rows = [[0, 0, 0], ...packed.map((_, i) => [2, 5, i]), [1, start.length, 0], [1, at, 0]].map(([t, a, b]) => String.fromCharCode(t, a >> 8, a & 255, b)).join('');
    const file = bin(`${start}${five}6 0 obj\n<< /Type /XRef /Size 7 /Root 1 0 R /W [1 2 1] /Length ${rows.length} >>\nstream\n${rows}\nendstream\nendobj\nstartxref\n${at}\n%%EOF\n`);
    const turned = await pickPages(file, [2, 1]);
    const last = text(await pickPages(turned, [1]));
    expect((await inspectPdf(turned)).pageCount).toBe(2);
    expect(last).toContain('/UserUnit 2');
    expect(last).not.toContain('/UserUnit 1');
  });

  test('says what is wrong with a locked file and with an empty choice', async () => {
    await expect(pickPages(pdf(['<< /Type /Catalog >>'], '/Encrypt 9 0 R'), [1])).rejects.toThrow(LOCKED);
    await expect(pickPages(FILE, [9])).rejects.toThrow('Choose at least one page.');
  });
});

test('photos become one page each: A4 turned to fit, or as large as the photo', async () => {
  const photos = [{ bytes: bin('\xff\xd8wide'), width: 800, height: 400 }, { bytes: bin('\xff\xd8tall'), width: 400, height: 800 }];
  const a4 = await inspectPdf(photosToPdf(photos));
  expect(a4.pages.map((p) => p.mediaBox)).toEqual([[0, 0, 841.89, 595.28], [0, 0, 595.28, 841.89]]);
  expect((await inspectPdf(photosToPdf(photos, { paper: 'photo' }))).pages.map((p) => p.mediaBox)).toEqual([[0, 0, 600, 300], [0, 0, 300, 600]]);
  expect(text(photosToPdf(photos))).toContain('\xff\xd8wide');
});

test('page lists', () => {
  expect(pageList('2-4, 7', 9)).toEqual([2, 3, 4, 7]);
  expect(pageList('3, 1;3', 3)).toEqual([3, 1]);
  for (const bad of ['', '0', '4-2', '10', 'two', '1-', '-3']) expect(pageList(bad, 9), bad).toBeNull();
});

describe('words that open the tools', () => {
  const pdfs = [{ name: 'a.pdf' }], photos = [{ name: 'a.jpg' }];
  test('with a file, or when the words name it', () => {
    expect(pdfJob('take pages 2 to 4', { pdfs })).toMatchObject({ tool: 'split', pages: '2-4', files: pdfs });
    expect(pdfJob('split this pdf into pages')).toMatchObject({ tool: 'split', pages: '', files: [] });
    expect(pdfJob('delete pages 2-4, 7', { pdfs })).toMatchObject({ tool: 'order', drop: [2, 3, 4, 7] });
    expect(pdfJob('make this a pdf', { photos })).toMatchObject({ tool: 'photo', files: photos });
  });
  test('without either they go to the AI: "delete page 3" can be about a website', () => {
    for (const t of ['delete page 3', 'take pages 2 to 4', 'make this a pdf', 'how do I split a pdf']) expect(pdfJob(t), t).toBeNull();
  });
  test('the rows of Plugins open them, not Studio', () => {
    for (const [id, tool] of [['studio.photo-to-pdf', 'photo'], ['studio.split-pdf', 'split'], ['studio.reorder-pdf', 'order']]) {
      const p = PLUGINS.find((x) => x.id === id), got = [];
      expect(opensStudio(p)).toBe(false);
      pickPlugin(p, { onClose() {}, onPdfTool: (t) => got.push(t) });
      expect(got).toEqual([tool]);
    }
  });
});

test('pictures and answers of a page that goes do not stay behind through a shared list, and a reused object number is found', async () => {
  const bodies = [
    '<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [8 0 R] >> >>',
    '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 /MediaBox [0 0 50 60] /Resources << /XObject << /Im#31 6 0 R /Im2 7 0 R >> >> >>',
    '<< /Type /Page /Parent 2 0 R /Contents 5 1 R /Annots [9 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /Annots [11 0 R] >>',
    stream('/Im1 Do'),
    '<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /Length 4 >>\nstream\nSHOW\nendstream',
    '<< /Type /XObject /Subtype /Image /Width 1 /Height 1 /Length 4 >>\nstream\nHIDE\nendstream',
    '<< /T (top) /Kids [9 0 R 10 0 R] >>',
    '<< /Subtype /Widget /Parent 8 0 R /V (mine) >>',
    '<< /T (other) /Parent 8 0 R /V (PRIVATE) /Kids [11 0 R] >>',
    '<< /Subtype /Widget /Parent 10 0 R >>',
  ];
  const file = bin(text(pdf(bodies)).replace('5 0 obj', '5 1 obj').replace(/(xref\n0 12\n(?:.{19}\n){5}\d{10}) 00000/, '$1 00001'));
  const s = text(await pickPages(file, [1]));
  expect(s).toContain('SHOW');
  expect(s).not.toContain('HIDE');
  expect(s).toContain('(mine)');
  expect(s).not.toContain('PRIVATE');
  expect(s).toContain('5 1 obj');
  expect(s).toMatch(/\d{10} 00001 n /);
  expect((await inspectPdf(bin(s))).pageCount).toBe(1);
});

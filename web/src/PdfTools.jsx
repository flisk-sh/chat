import {useState, useEffect, useRef} from 'react';
import {Dialog} from '@astryxdesign/core/Dialog';
import {HStack} from '@astryxdesign/core/Layout';
import {Text, Heading} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {TextInput} from '@astryxdesign/core/TextInput';
import {SegmentedControl, SegmentedControlItem} from '@astryxdesign/core/SegmentedControl';
import {ArrowDownIcon, ArrowDownTrayIcon, ArrowTopRightOnSquareIcon, ArrowUpIcon, DocumentTextIcon, PhotoIcon, TrashIcon, XMarkIcon} from '@heroicons/react/24/outline';
import {errorText} from './error-text.js';
import {readPdfBytes} from './sign-pdf.js';
import {pageList, photosToPdf, pickPages, readPages} from './pdf-pages.js';
import {buildZip, decodeImage, encodeCanvasJpeg, sourceToBlob} from './heic.js';

const PHOTO_SIDE = 2400; // pixels on the long side: sharp on A4, and thirty phone photos still make a file one can mail
const TITLES = {photo: 'Photo to PDF', split: 'Split or extract PDF pages', order: 'Reorder or delete PDF pages'};
const LEADS = {
  photo: 'Puts your photos into one PDF, a page for each. Nothing is uploaded.',
  split: 'Type the pages you want, or get every page as its own file. Nothing is uploaded.',
  order: 'Move pages up or down, or take them out. Nothing is uploaded.',
};
const baseOf = (name) => String(name || 'document').replace(/\.[a-z0-9]{2,5}$/i, '') || 'document';

function save(bytes, name, type = 'application/pdf') {
  const url = URL.createObjectURL(new Blob([bytes], {type}));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// A phone writes "turn me" into its photos, and this way of reading them follows it in every browser.
async function decodeTurned(blob, file) {
  if (/jpe?g/i.test(blob.type) && typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob, {imageOrientation: 'from-image'});
      return {width: bmp.width, height: bmp.height, draw: (ctx, w, h) => ctx.drawImage(bmp, 0, 0, w, h), close: () => bmp.close()};
    } catch { /* the other ways below */ }
  }
  return decodeImage(blob, file);
}

async function photoOf(file) {
  const decoded = await decodeTurned(sourceToBlob(file), file);
  try {
    const k = Math.min(1, PHOTO_SIDE / Math.max(decoded.width, decoded.height));
    const {blob, bytes, width, height} = await encodeCanvasJpeg({draw: decoded.draw, width: Math.round(decoded.width * k), height: Math.round(decoded.height * k)}, 0.88);
    return {bytes, width, height, name: file.name || 'photo', url: URL.createObjectURL(blob)};
  } finally { decoded.close(); }
}

const move = (list, i, to) => { const next = [...list]; next.splice(to, 0, ...next.splice(i, 1)); return next; };

// One row for each photo or page. "Move up" stays under the finger, so a page can go up several places.
function Rows({items, onChange, label}) {
  return (
    <div role="list" aria-label={label} className="pdf-rows">
      {items.map((it, i) => (
        <div key={it.key} role="listitem" className="pdf-row">
          {it.url ? <img src={it.url} alt="" width={40} height={40} style={{objectFit: 'cover', borderRadius: 'var(--radius)'}} /> : null}
          <span style={{flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap'}} title={it.name}>{it.name}</span>
          <Button label={`Move up: ${it.name}`} variant="ghost" size="sm" isIconOnly icon={<Icon icon={ArrowUpIcon} size="sm" />} isDisabled={i === 0} onClick={() => onChange(move(items, i, i - 1))} />
          <Button label={`Move down: ${it.name}`} variant="ghost" size="sm" isIconOnly icon={<Icon icon={ArrowDownIcon} size="sm" />} isDisabled={i === items.length - 1} onClick={() => onChange(move(items, i, i + 1))} />
          <Button label={`Remove: ${it.name}`} variant="ghost" size="sm" isIconOnly icon={<Icon icon={TrashIcon} size="sm" />} onClick={() => onChange(items.filter((x) => x !== it))} />
        </div>
      ))}
    </div>
  );
}

// job: null, or {tool: 'photo' | 'split' | 'order', files, pages (text for split), drop or order (page numbers for order)}.
export function PdfToolsDialog({job, onClose}) {
  const open = !!job, tool = job?.tool || 'split', photo = tool === 'photo';
  const input = useRef(null);
  const run = useRef(0); // only the newest reading of files may show its result
  const urls = useRef([]);
  const [doc, setDoc] = useState(null); // {name, bytes, info}
  const [items, setItems] = useState([]);
  const [pages, setPages] = useState('');
  const [paper, setPaper] = useState('a4');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = async (files, ask = {}) => {
    const list = [...(files || [])].filter(Boolean);
    if (!list.length) return;
    const mine = ++run.current;
    setBusy(true); setErr('');
    try {
      if (photo) {
        const got = [];
        let wrong = '';
        for (const f of list) {
          if (mine !== run.current) return;
          try {
            const p = await photoOf(f);
            urls.current.push(p.url);
            got.push({...p, key: p.url});
          } catch (e) {
            const why = errorText(e, 'Could not read that image. Try a HEIC, PNG, WebP, or JPEG file.');
            wrong ||= (f.name || 'image') + ': ' + (window.__t?.(why) ?? why);
          }
        }
        if (mine !== run.current) return;
        setItems((have) => [...have, ...got]);
        if (wrong) setErr(wrong);
      } else {
        const bytes = await readPdfBytes(list[0]);
        const info = await readPages(bytes);
        if (mine !== run.current) return;
        const all = Array.from({length: info.pageCount}, (_, i) => i + 1);
        const first = (ask.order || []).filter((n) => all.includes(n));
        const order = [...first, ...all.filter((n) => !first.includes(n))].filter((n) => !(ask.drop || []).includes(n));
        setDoc({name: list[0].name || 'document.pdf', bytes, info});
        setItems(order.map((n) => ({key: n, page: n, name: `Page ${n}`})));
        setPages(ask.pages || '');
      }
    } catch (e) {
      if (mine === run.current) { setDoc(null); setItems([]); setErr(errorText(e, 'Could not read the PDF structure.')); }
    } finally {
      if (mine === run.current) setBusy(false);
    }
  };

  useEffect(() => {
    if (job) { void load(job.files, job); return; }
    run.current++;
    urls.current.forEach((u) => URL.revokeObjectURL(u)); urls.current = [];
    setDoc(null); setItems([]); setPages(''); setErr(''); setBusy(false);
  }, [job]);

  const count = doc?.info.pageCount || 0;
  const wanted = pageList(pages, count);
  const work = async (make) => {
    setBusy(true); setErr('');
    try { await make(); } catch (e) { setErr(errorText(e, 'Could not read the PDF structure.')); } finally { setBusy(false); }
  };
  const savePhotos = () => work(() => save(photosToPdf(items, {paper}), items.length === 1 ? baseOf(items[0].name) + '.pdf' : 'photos.pdf'));
  const savePicked = () => work(async () => save(await pickPages(doc.info, wanted), `${baseOf(doc.name)}-pages.pdf`));
  const saveOrder = () => work(async () => save(await pickPages(doc.info, items.map((x) => x.page)), `${baseOf(doc.name)}-new.pdf`));
  const saveEach = () => work(async () => {
    const files = [];
    for (let n = 1; n <= count; n++) files.push({name: `${baseOf(doc.name)}-${String(n).padStart(String(count).length, '0')}.pdf`, data: await pickPages(doc.info, [n])});
    save(buildZip(files), `${baseOf(doc.name)}-pages.zip`, 'application/zip');
  });
  const look = () => { const url = URL.createObjectURL(new Blob([doc.bytes], {type: 'application/pdf'})); window.open(url, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(url), 60000); };
  const have = photo ? items.length > 0 : !!doc;
  const down = <Icon icon={ArrowDownTrayIcon} size="sm" />;

  return (
    <Dialog isOpen={open} onOpenChange={(o) => !o && onClose()} width={560} purpose="form" aria-labelledby="pdf-tool-title">
      <div className="pdf-tool" style={{display: 'flex', flexDirection: 'column', gap: 12, flex: 1, minHeight: 0, maxHeight: 'min(82dvh, 680px)'}}>
        <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8}}>
          <Heading level={3} id="pdf-tool-title">{TITLES[tool]}</Heading>
          <Button label="Close" variant="ghost" size="sm" isIconOnly icon={<Icon icon={XMarkIcon} size="sm" />} onClick={onClose} />
        </div>
        <Text type="supporting" color="secondary">{LEADS[tool]}</Text>
        <input ref={input} type="file" multiple={photo} accept={photo ? 'image/*,.heic,.heif,.hif' : 'application/pdf,.pdf'} hidden onChange={(e) => { const picked = [...e.target.files]; e.target.value = ''; void load(picked, doc ? {} : job || {}); }} />
        <HStack gap={2} wrap="wrap" align="center">
          <Button label={photo ? (have ? 'Add more photos' : 'Choose photos') : have ? 'Choose another PDF' : 'Choose PDF'} variant={have ? 'secondary' : 'primary'} icon={<Icon icon={photo ? PhotoIcon : DocumentTextIcon} size="sm" />} isDisabled={busy} data-autofocus onClick={() => input.current?.click()} />
          {doc && <Button label="Look at the PDF" variant="ghost" icon={<Icon icon={ArrowTopRightOnSquareIcon} size="sm" />} onClick={look} />}
        </HStack>
        {doc && <Text type="supporting" weight="semibold" style={{overflowWrap: 'anywhere'}}><span>{doc.name}</span> · <span>{count + (count === 1 ? ' page' : ' pages')}</span></Text>}
        {photo && have && (
          <SegmentedControl size="sm" value={paper} onChange={setPaper} label="Page size">
            <SegmentedControlItem value="a4" label="A4 pages" />
            <SegmentedControlItem value="photo" label="As the photo" />
          </SegmentedControl>
        )}
        {have && tool !== 'split' && items.length > 0 && <Rows items={items} onChange={setItems} label={photo ? 'Photos in the PDF' : 'Pages in the PDF'} />}
        {doc && tool === 'split' && (
          <TextInput label="Pages to keep" value={pages} onChange={setPages} placeholder="2-4, 7" autoComplete="off"
            status={pages.trim() && !wanted ? {type: 'error', message: `Use page numbers from 1 to ${count}, for example 2-4, 7.`} : undefined} />
        )}
        {busy && <Text color="secondary" role="status">Working on it…</Text>}
        {err && <Text color="error" role="alert">{err}</Text>}
        {have && (
          <HStack gap={2} wrap="wrap" align="center">
            {photo && <Button label="Download PDF" variant="primary" icon={down} isDisabled={busy} onClick={savePhotos} />}
            {tool === 'order' && <Button label="Download PDF" variant="primary" icon={down} isDisabled={busy || !items.length} onClick={saveOrder} />}
            {tool === 'split' && <Button label="Download these pages" variant="primary" icon={down} isDisabled={busy || !wanted} onClick={savePicked} />}
            {tool === 'split' && count > 1 && <Button label="Every page as a file (ZIP)" variant="secondary" icon={down} isDisabled={busy} onClick={saveEach} />}
          </HStack>
        )}
      </div>
    </Dialog>
  );
}

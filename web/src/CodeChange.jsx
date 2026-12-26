import {useEffect, useRef, useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Text} from '@astryxdesign/core/Text';
import {approvePending, refusePending} from './connector-commands.js';

const STATUS = {added: 'New file', changed: 'Changed', deleted: 'Deleted'};
const OPEN_LINES = 60; // more lines than this start folded, and the button says how many
const linesOf = (patch) => patch.split('\n');
const kind = (l) => (l.startsWith('@@') ? 'at' : l[0] === '+' ? 'add' : l[0] === '-' ? 'del' : '');

function File({file}) {
  const lines = file.patch ? linesOf(file.patch) : [];
  const [open, setOpen] = useState(lines.length <= OPEN_LINES);
  return (
    <li className="code-file">
      <div className="code-head"><code className="code-path" dir="ltr">{file.path}</code> <Text type="supporting" color="secondary">{STATUS[file.status]}</Text> <span className="code-count">+{file.added} −{file.removed}</span></div>
      {file.hiddenCharacters && <Text weight="semibold">This file has invisible characters that can make code look different from what it does.</Text>}
      {file.patch === null && <Text>The lines of this file cannot be shown.</Text>}
      {lines.length > OPEN_LINES && <Button size="sm" variant="secondary" aria-expanded={open} label={open ? 'Hide the lines' : 'Show ' + lines.length + ' lines'} onClick={() => setOpen(!open)} />}
      {/* The lines scroll inside this box, and Safari lets a keyboard scroll only what can have the focus: so it has a tab stop. */}
      {open && lines.length > 0 && <pre className="code-lines" dir="ltr" role="group" tabIndex={0} /* NOSONAR */ aria-label={file.path}>{lines.map((l, i) => <span key={i} className={kind(l)}>{l + '\n'}</span>)}</pre>}
    </li>
  );
}

// One change to the code of a repository (docs/adr/0028). The lines come from connectors, made from the files it will save, and are plain
// text here. Only the button saves: no word in the chat and no answer of the AI can.
export function CodeChange({pending, onAgain}) {
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState(null);
  const result = useRef(null);
  const p = pending.preview;
  const over = done && !done.retry;
  useEffect(() => { if (over) result.current?.focus({preventScroll: true}); }, [over]);
  const answer = async (which) => {
    if (busy || over) return;
    setBusy(which);
    setDone(await (which === 'save' ? approvePending(pending.id, fetch, {code: true}) : refusePending(pending.id)));
    setBusy('');
  };
  return (
    <div role="group" aria-label="A change to your code" className="code-card">
      {p ? <>
        <code className="code-title" dir="auto">{p.title}</code>
        <dl className="code-facts">
          <dt>Repository</dt><dd><code dir="ltr">{p.repo}</code> <Badge label={p.private ? 'Private' : 'Public'} variant={p.private ? 'neutral' : 'warning'} /></dd>
          <dt>Branch</dt><dd><code dir="ltr">{p.branch}</code></dd>
          <dt>Pull request for</dt><dd><code dir="ltr">{p.into}</code></dd>
          <dt>Tested</dt><dd>Not tested yet</dd>
        </dl>
        <ul className="code-files">{p.files.map((f) => <File key={f.path} file={f} />)}</ul>
      </> : <Text>The changed lines cannot be shown, so this change cannot be saved from here. Ask for it again.</Text>}
      <div ref={result} role="status" tabIndex={-1} className="code-result">
        {done && !busy && <Text>{done.text}</Text>}
      </div>
      {done?.url && !busy && <Button label={done.label} variant="primary" href={done.url} target="_blank" />}
      {done?.again && !busy && onAgain && <Button label="Prepare it again" variant="secondary" onClick={() => onAgain()} />}
      {!over && <div className="code-answers">
        {p && <Button label="Save to GitHub" variant="primary" isLoading={busy === 'save'} isDisabled={busy === 'refuse'} onClick={() => answer('save')} />}
        <Button label="Do not save" variant="secondary" isLoading={busy === 'refuse'} isDisabled={busy === 'save'} onClick={() => answer('refuse')} />
      </div>}
    </div>
  );
}

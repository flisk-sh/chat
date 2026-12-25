// The mail address of one conversation and every mail that came to it (docs/adr/0022). The person reads a mail here first; only
// "Use this mail" gives one to the AI. A mail is text from a stranger: it is shown inside <pre>, so no link in it can be pressed, no
// picture loads, and the page's own translation leaves it alone.
import {useCallback, useEffect, useRef, useState} from 'react';
import {Button} from '@astryxdesign/core/Button';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Text} from '@astryxdesign/core/Text';

export const ASK_WORDS = 'Give me a mail address for this';
export const SIGN_IN = 'Sign in with GitHub to get a mail address here. Or paste the code from your own mail.';
export const MAIL_FIRST = 'Write what to do with the mail.';
export const NO_FILES = 'A mail and files cannot go together. Remove one of them.';
export const NO_LOGIN = 'Your AI login cannot get a mail from here. Choose another AI.';
const OFFLINE = 'Could not reach Chat. Check your connection and try again.';

export async function mailCall(action, body) {
  try {
    const res = await fetch('/api/mail/' + action, {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify(body)});
    const j = await res.json().catch(() => ({}));
    return res.ok ? j : {error: j.error || OFFLINE, gone: res.status === 404};
  } catch (e) { return {error: OFFLINE}; }
}

const when = (seconds, style) => { try { return new Date(seconds * 1000).toLocaleString(document.documentElement.lang || undefined, style); } catch (e) { return ''; } };
const NOTES = {too_big: 'This mail was too big, so its text was not kept.', unreadable: 'The text of this mail could not be read.', cut: 'Only the first part of this mail was kept.'};
// The words of a mail never go through the page's translation: <pre> and <code> are left alone by it (src/i18n-script.js).
const Raw = ({children, className = ''}) => <pre className={'mail-raw ' + className} dir="auto">{children}</pre>;

function Mail({task, mail, onUse}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(null);
  const [error, setError] = useState('');
  const toggle = async () => {
    setOpen(!open);
    if (open || text !== null) return;
    setError('');
    const r = await mailCall('read', {task, id: mail.id});
    if (r.error) setError(r.error); else setText(r.mail.text);
  };
  return (
    <li className="mail-item">
      <button type="button" className="mail-row" aria-expanded={open} onClick={toggle}>
        <Raw className="mail-subject">{mail.subject || '–'}</Raw>
        <Raw className="mail-from">{mail.from}</Raw>
        <span className="mail-time">{when(mail.received, {day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'})}</span>
      </button>
      {open && <VStack gap={2} className="mail-open">
        {NOTES[mail.note] && <Text color="secondary">{NOTES[mail.note]}</Text>}
        {error ? <Text role="alert">{error}</Text> : text === null ? <Text color="secondary">Opening the mail</Text> : text ? <Raw className="mail-text">{text}</Raw> : null}
        {!!text && <Button label="Use this mail" variant="primary" onClick={() => onUse({task, id: mail.id, subject: mail.subject})} />}
      </VStack>}
    </li>
  );
}

export function MailCard({task, onCopy, onUse}) {
  const [box, setBox] = useState(null);
  const [mails, setMails] = useState([]);
  const [state, setState] = useState('checking'); // checking | ready | gone | deleted
  const [error, setError] = useState('');
  const [sure, setSure] = useState(false);
  const busy = useRef(false);

  const check = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setState('checking'); setError('');
    const r = await mailCall('list', {task});
    busy.current = false;
    if (r.gone) { setState('gone'); return; }
    if (r.error) setError(r.error); else { setBox(r.mailbox); setMails(r.mails.slice().reverse()); }
    setState('ready');
  }, [task]);

  useEffect(() => { void check(); }, [check]);
  // The person was on the site and comes back: look once.
  const live = state === 'ready' && !box?.closed;
  useEffect(() => {
    if (!live) return undefined;
    const back = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [live, check]);

  const act = async (action) => {
    if (busy.current) return;
    busy.current = true;
    const r = await mailCall(action, {task});
    busy.current = false;
    if (r.error && !r.gone) { setError(r.error); return; }
    if (action === 'delete' || r.gone) { setMails([]); setBox(null); setState(action === 'delete' ? 'deleted' : 'gone'); return; }
    void check();
  };

  if (state === 'gone' || state === 'deleted') return <div className="mail-card" role="group" aria-label="Mail address"><Text>{state === 'deleted' ? 'The mail address and its mails are deleted.' : 'This mail address is not there any more.'}</Text></div>;
  return (
    <div className="mail-card" data-live="" role="group" aria-label="Mail address">
      {box && <>
        <Text weight="semibold">{box.closed ? 'This mail address is closed' : 'Your mail address for this chat'}</Text>
        <Raw className="mail-address">{box.address}</Raw>
        {!box.closed && <>
          <HStack gap={2} wrap="wrap">
            <Button label="Copy the address" variant="secondary" onClick={() => onCopy(box.address)} />
            <Button label="Check for new mail" variant="primary" isDisabled={state === 'checking'} onClick={() => { void check(); }} />
          </HStack>
          <Text color="secondary">Type it on the site yourself. Mails to it show up here. If the site refuses it, use your own mail.</Text>
        </>}
      </>}
      <div role="status" className="mail-status">
        {state === 'checking' && <Text color="secondary">Looking for mail</Text>}
        {state === 'ready' && box && !mails.length && !error && <Text>No mail yet.</Text>}
      </div>
      {error && <VStack gap={2}><Text role="alert">{error}</Text>{!box && <Button label="Try again" variant="secondary" onClick={() => { void check(); }} />}</VStack>}
      {mails.length > 0 && <ul className="mail-list" aria-label="Mails">{mails.map((m) => <Mail key={m.id} task={task} mail={m} onUse={onUse} />)}</ul>}
      {box && <>
        <Text color="secondary"><span>All of it is deleted on:</span> <span>{when(box.deleteAfter, {day: 'numeric', month: 'long'})}</span></Text>
        {sure ? <VStack gap={2}>
          <Text>Delete the address and all its mails? This cannot be undone.</Text>
          <HStack gap={2} wrap="wrap">
            <Button label="Yes, delete" variant="destructive" onClick={() => { setSure(false); void act('delete'); }} />
            <Button label="Keep it" variant="secondary" onClick={() => setSure(false)} />
          </HStack>
        </VStack> : <HStack gap={2} wrap="wrap">
          {!box.closed && <Button label="I am done" variant="ghost" onClick={() => { void act('close'); }} />}
          <Button label="Delete now" variant="ghost" onClick={() => setSure(true)} />
        </HStack>}
      </>}
    </div>
  );
}

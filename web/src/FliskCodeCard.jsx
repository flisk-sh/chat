import {useState} from 'react';
import {Badge} from '@astryxdesign/core/Badge';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Text} from '@astryxdesign/core/Text';
import {useToast} from '@astryxdesign/core/Toast';
import {FLISK_CODE_INSTALL, FLISK_CODE_LINUX, FLISK_CODE_MAC, HANDOFF_MAX, deviceOf, handoffText, openLink} from '../../src/flisk-code.js';
import {countView} from './engaged.js';

const WHY = {
  asked: 'Flisk Code is an app that works in a folder on your own computer and asks before each change.',
  program: 'This needs a program that does not run on chat’s computer. Flisk Code works on your own computer, where you can have that program.',
  folder: 'Chat cannot open folders on your computer. Flisk Code works in the folder you choose.',
  steps: 'This is more work than one answer in chat can hold. Flisk Code works on it step by step, for as long as you let it.',
};

const CLOSED = globalThis.window?.chatKey?.('flisk_code_closed') || 'flisk_code_closed';
const closedList = () => { try { const l = JSON.parse(localStorage.getItem(CLOSED) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; } };
export const isClosed = (chatId) => closedList().includes(chatId);
const close = (chatId) => { try { localStorage.setItem(CLOSED, JSON.stringify([...closedList().filter((x) => x !== chatId), chatId].slice(-50))); } catch { /* storage blocked: closed until the page is loaded again */ } };

// Chat did its part and the work is bigger than chat: one card, once in a conversation (docs/adr/0023).
export function FliskCodeCard({why, turns, at, chatId, device = deviceOf(navigator)}) {
  const [closed, setClosed] = useState(() => isClosed(chatId));
  const [edited, setEdited] = useState(null); // null: the person has not changed the text, so it follows the conversation
  const [copied, setCopied] = useState(null); // the text on the clipboard: "Copied" is true only while the card still holds the same text
  const toast = useToast();
  if (closed) return null;
  // A program with no Linux version is no help on Linux: that person needs a Mac, like somebody on a phone.
  const on = device === 'linux' && why === 'program' ? 'phone' : device;
  const text = edited ?? handoffText(turns, at, (s) => window.__t?.(s) ?? s);
  const copy = async (what, page) => {
    countView(page);
    try { await navigator.clipboard.writeText(what); setCopied(what); } catch {
      setCopied(null);
      toast({body: 'Could not copy. Select the text and press Ctrl or ⌘ + C.', type: 'error'});
    }
  };
  return (
    <Card role="group" aria-label="Flisk Code" className="flisk-code-card" ref={(el) => { if (el) countView('/flisk-code/card'); }}><VStack gap={3}>
      <HStack gap={2} align="center" wrap="wrap">
        {on !== 'windows' && <Badge label="Recommended" variant="info" />}
        <Text weight="semibold">Do this in Flisk Code</Text>
      </HStack>
      <Text>{WHY[why]}</Text>
      {on === 'mac' && <>
        <Text type="supporting" color="secondary">It is early software. Paste this line in Terminal, then sign in with your Flisk account.</Text>
        <pre className="flisk-code-cmd" dir="ltr">{FLISK_CODE_MAC}</pre>
      </>}
      {on === 'linux' && <>
        <Text type="supporting" color="secondary">It is early software: you need Bun. Then sign in with your Flisk account.</Text>
        <pre className="flisk-code-cmd" dir="ltr">{FLISK_CODE_LINUX}</pre>
      </>}
      {on === 'phone' && <Text type="supporting" color="secondary">{why === 'program' ? 'Open code.flisk.si on a Mac and paste the task there.' : 'Open code.flisk.si on a Mac or a Linux computer and paste the task there.'}</Text>}
      {on === 'windows' && <Text type="supporting" color="secondary">There is no Flisk Code for Windows yet. Ask chat for a smaller first part.</Text>}
      <HStack gap={2} wrap="wrap">
        {on === 'mac' && <Button label={copied === FLISK_CODE_MAC ? 'Copied' : 'Copy the install line'} variant="primary" onClick={() => copy(FLISK_CODE_MAC, '/flisk-code/download')} />}
        {on === 'mac' && <Button label="Open in Flisk Code" variant="secondary" href={openLink(text)} onClick={() => countView('/flisk-code/open')} />}
        {on !== 'windows' && <Button label={copied === text ? 'Copied' : 'Copy the task'} variant={on === 'mac' ? 'secondary' : 'primary'} onClick={() => copy(text, '/flisk-code/copy')} />}
        {on !== 'windows' && <Button label="How to install" variant="ghost" href={FLISK_CODE_INSTALL} target="_blank" rel="noopener" />}
        <Button label="Close" variant="ghost" onClick={() => { close(chatId); setClosed(true); }} />
      </HStack>
      {on === 'mac' && <Text type="supporting" color="secondary">If nothing opens, install the app first.</Text>}
      {on !== 'windows' && <details className="flisk-code-text">
        <summary>See and change the text that goes along</summary>
        <textarea dir="auto" aria-label="The text that goes along" rows={10} maxLength={HANDOFF_MAX} value={text} onChange={(e) => setEdited(e.target.value)} />
      </details>}
    </VStack></Card>
  );
}

import {useEffect, useRef} from 'react';
import {HStack} from '@astryxdesign/core/Layout';
import {Text} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {ArrowTopRightOnSquareIcon, ClipboardDocumentIcon, XMarkIcon} from '@heroicons/react/24/outline';
import {useCopy} from './use-copy.js';

// The page this chat published (/s/<id>), shown beside the conversation, as Astryx's AI chat template shows its artifact (#438).
// The page keeps its own sandbox: the server sends `Content-Security-Policy: sandbox allow-scripts allow-forms` with every /s/<id>, so it cannot
// reach the chat. (An iframe sandbox attribute on top of that was blocked in the in-app browser, so the header is the one rule.)
// Wide screens: a column next to the chat. Phones: it covers the screen, and Close brings the chat back.
// A menu or a dialog that is open over the chat takes Escape first: it is open, or it has already used the key. A tooltip or a toast does not count.
const LAYER = 'dialog[open], .chat-lang[open], [popover]:popover-open:not([role="tooltip"]):not(:has([data-toast-id]))';

export function PagePanel({url, onClose}) {
  const copy = useCopy();
  const box = useRef(null);
  const opener = useRef(null);
  const top = useRef({});
  // Looked up before that menu closes itself: this listener is added once, so it is there before the menu adds its own.
  useEffect(() => {
    const before = (e) => { if (e.key === 'Escape') top.current = {layer: !!document.querySelector(LAYER), tip: !!document.querySelector('[role="tooltip"]:popover-open')}; };
    window.addEventListener('keydown', before, true);
    return () => window.removeEventListener('keydown', before, true);
  }, []);
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape' && !top.current.layer && (top.current.tip || !e.defaultPrevented)) onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  // Remember the Preview button that opened this page. On a phone the panel covers the chat, so the focus moves into it.
  useEffect(() => {
    if (!box.current.contains(document.activeElement)) opener.current = document.activeElement;
    if (matchMedia('(max-width:767px)').matches) box.current.querySelector('button').focus();
  }, [url]);
  // Closed with the focus inside: it goes back to that button, not to the top of the page.
  useEffect(() => () => { if (document.activeElement === document.body && opener.current?.isConnected) opener.current.focus({preventScroll: true}); }, []);
  return (
    <aside ref={box} className="page-panel" aria-label="Page preview">
      <HStack gap={1} align="center" justify="between" className="page-panel-bar">
        <Text weight="semibold">Live page</Text>
        <HStack gap={1}>
          <Button label="Copy link" variant="ghost" size="sm" isIconOnly icon={<Icon icon={ClipboardDocumentIcon} size="sm" />} onClick={() => copy(url)} />
          <Button label="Open in a new tab" variant="ghost" size="sm" isIconOnly icon={<Icon icon={ArrowTopRightOnSquareIcon} size="sm" />} href={url} target="_blank" />
          <Button label="Close preview" variant="ghost" size="sm" isIconOnly icon={<Icon icon={XMarkIcon} size="sm" />} onClick={onClose} />
        </HStack>
      </HStack>
      <iframe title="Preview of the page" src={url} referrerPolicy="no-referrer" className="page-panel-frame" />
    </aside>
  );
}

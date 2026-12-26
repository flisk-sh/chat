import {useState} from 'react';
import {Dialog} from '@astryxdesign/core/Dialog';
import {Button} from '@astryxdesign/core/Button';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Text, Heading} from '@astryxdesign/core/Text';
import {Icon} from '@astryxdesign/core/Icon';
import {KeyIcon} from '@heroicons/react/24/outline';
import {Brand} from './Brand.jsx';
import {keyFor} from './api.js';
import {focusIfLost} from './autofocus.js';
import {useVault} from './Pickers.jsx';

const Row = ({brand, name, text, children}) => (
  <div className="connect-row" role="group" aria-label={name}>
    {brand ? <Brand name={brand} size={32} /> : <span className="connect-key"><Icon icon={KeyIcon} size="md" /></span>}
    <div className="connect-text"><Text weight="semibold">{name}</Text><Text type="supporting" color="secondary">{text}</Text></div>
    {children && <HStack gap={2} wrap="wrap" className="connect-ctl">{children}</HStack>}
  </div>
);

// "Connect your AI" (docs/adr/0030): the accounts a person may already have, one button each. Models and keys come after it, not first.
export function ConnectAiDialog({open, onClose, sel, onFree, onOpenRouter, onDisconnect, onModels}) {
  useVault();
  const [, redraw] = useState(0);
  const connected = !!keyFor('openrouter');
  const inUse = <Text type="supporting" weight="semibold">In use</Text>;
  return (
    <Dialog isOpen={open} onOpenChange={(o) => !o && onClose()} width={560} purpose="info" aria-labelledby="connect-title">
      <VStack gap={4} className="connect-dialog">
        <VStack gap={1}>
          <Heading level={3} id="connect-title">Connect your AI</Heading>
          <Text color="secondary">Use an account you already have, and it answers in chat.</Text>
        </VStack>
        <Row brand="wolf" name="The free AI" text="No account needed. It has a daily limit.">
          {sel.free ? inUse : <Button label="Use the free AI" variant="secondary" onClick={onFree} />}
        </Row>
        <Row brand="openrouter" name="OpenRouter" text={connected ? 'Connected in this browser. You can end it at openrouter.ai/settings/keys too.' : 'Free account, 50 free requests a day.'}>
          {!connected && <Button label="Connect" aria-label="Connect OpenRouter" variant="primary" onClick={onOpenRouter} />}
          {connected && (sel.key === 'openrouter' ? inUse : <Button label="Use OpenRouter" variant="primary" onClick={onOpenRouter} />)}
          {connected && <Button label="Disconnect" aria-label="Disconnect OpenRouter" variant="ghost" onClick={(e) => { const row = e.currentTarget.closest('.connect-row'); onDisconnect(); redraw((n) => n + 1); focusIfLost(() => row.querySelector('button')); }} />}
        </Row>
        <Row brand="claude" name="Claude Pro or Max" text="Anthropic does not allow this subscription in other apps. Use OpenRouter or an API key here." />
        <Row name="I have an API key" text="You pay the company for each use. This is not your subscription.">
          <Button label="Paste a key" variant="secondary" onClick={onModels} />
        </Row>
        <HStack gap={2} justify="end" wrap="wrap">
          <Button label="Choose another model" variant="ghost" onClick={onModels} />
          <Button label="Close" variant="secondary" onClick={onClose} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

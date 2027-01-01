// The microphone beside Send (docs/adr/0039): one press listens, the next writes what was said into the box.
import {Button} from '@astryxdesign/core/Button';
import {Icon} from '@astryxdesign/core/Icon';
import {MicrophoneIcon} from '@heroicons/react/24/outline';
import {StopIcon} from '@heroicons/react/24/solid';
import {Tip} from './Tip.jsx';
import {KEYS} from './keymap.js';

export function MicButton({listening, writing, onPress}) {
  return (
    <Tip title={listening ? 'Listening' : 'Dictate'} scene="dictate" keys={KEYS.dictate} placement="above"
      text={listening ? 'Stops listening and writes what you said into the box.' : 'Dictate: speak your task and it turns into text.'}>
      <span className={listening ? 'mic listening' : 'mic'}>
        <Button label={listening ? 'Stop and write what I said' : 'Dictate'} isIconOnly size="sm" isLoading={writing}
          variant={listening ? 'primary' : 'ghost'} icon={<Icon icon={listening ? StopIcon : MicrophoneIcon} size="sm" />}
          onClick={() => { void onPress().catch(() => {}); }} />
      </span>
    </Tip>
  );
}

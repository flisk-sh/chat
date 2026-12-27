import {Text, Heading} from '@astryxdesign/core/Text';
import {Button} from '@astryxdesign/core/Button';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {PHOTO_TYPE, WAYS} from '../../src/homework-ask.js';

// The three ways to solve homework from photos (docs/adr/0007). They show above the box only while a photo is attached.
export const WAY_NAMES = {solve: 'Solve it for me', two: 'Show two ways', together: 'Solve it with me'};
// A press while an answer is on its way says why nothing starts (docs/adr/0019).
export const BUSY_NOTE = 'Still working on the last question. Wait for the answer, or press Stop.';
export const KEPT_LABEL = 'Photos kept for your next question';

export const TRY_NOTE = 'You are testing homework. Check the answers before you copy them.';

// What a tester sees before a photo is attached: without it the link opened the usual page and said nothing about homework (docs/adr/0018).
export function HomeworkStart({onPhotos}) {
  return (
    <VStack gap={3} align="center">
      <Heading level={1} className="greet">Take photos of your homework</Heading>
      <Text color="secondary" className="sub">Up to 10 photos. You get the steps and the answers.</Text>
      <Button label="Add photos" variant="primary" size="lg" onClick={onPhotos} />
    </VStack>
  );
}

export const isPage = (f) => !!(f && f.b64 && PHOTO_TYPE.test(f.type || ''));

// The words a press sends when the box is empty, in the language of the page.
export const wayWords = (way) => { const t = globalThis.window?.__t; return (t && t(WAY_NAMES[way])) || WAY_NAMES[way]; };

// Translated here, so that its remove button is called "Видалити Фото 1" and not "Видалити Photo 1".
export const pageName = (n) => { const t = globalThis.window?.__t; return (t && t('Photo ' + n)) || 'Photo ' + n; };

// `tokens` are the attached files: beside the message box ten of them would push the answer modes out of their row on a phone.
export function HomeworkBar({tokens, isTry, way = 'solve', onPick}) {
  return (
    <VStack gap={2}>
    <div className="homework-files">{tokens}</div>
    <HStack gap={2} wrap="wrap" vAlign="center">
      <Text type="caption" color="secondary">Homework in the photos?</Text>
      {WAYS.map((w) => <Button key={w} label={WAY_NAMES[w]} size="sm" variant={w === way ? 'primary' : 'secondary'} onClick={() => onPick(w)} />)}
    </HStack>
    {isTry && <Text type="caption" color="secondary">{TRY_NOTE}</Text>}
    </VStack>
  );
}

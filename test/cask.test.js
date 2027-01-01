import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const DMG = 'https://github.com/flisk-sh/chat/releases/latest/download/Flisk-Chat-macOS.dmg';

describe('the Mac app downloads', () => {
  test('the Homebrew cask and the README name the same released file', () => {
    expect(read('Casks/flisk-chat.rb')).toContain(`url "${DMG}"`);
    expect(read('README.md')).toContain(`](${DMG})`);
  });

  test('the cask clears the warning on the app it installed, and only there', () => {
    expect(read('Casks/flisk-chat.rb')).toContain('"-dr", "com.apple.quarantine", "#{appdir}/Flisk Chat.app"');
  });
});

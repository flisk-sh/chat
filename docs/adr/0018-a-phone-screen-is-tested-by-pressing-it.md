---
status: accepted
---
# A phone screen is tested by pressing it, at the height Safari leaves

## Context

The tester of homework ([0017](0017-a-link-for-testers-of-homework.md)) opened the link on an iPhone 15 and could not read anything. The tests were green. What was wrong:

1. **The + menu was a pile of words.** A rule made every button in the message box 44px high. On a phone the + menu opens as a sheet inside that box, so its cards were 44px high too, with 94 to 174px of words in them. "Attach files" is in that menu.
2. **The link opened the usual page.** Nothing said "homework" until a photo was attached.
3. **The title was cut off** under the top bar, and the "English" link lay over the send button.

The tests put the photos straight into the file input, so they never opened the menu. They ran at 390 × 844, the whole screen. Safari leaves a page 393 × 659 on an iPhone 15.

Agent testers, which walks through the live site on real phones, could not help. Its phone shell had `@capacitor/cli` 9 with version 6 of the other parts, on a Node that version 9 refuses, so the build ended before a phone started. The iOS part was never installed.

## Decision

1. **A tester sees homework first.** The link opens a screen with one button, "Add photos". It opens the photo picker directly.
2. **The 44px height is for the buttons of the box only.** A sheet or a dialog inside the box is as high as its words.
3. **On a phone the + menu is short.** A card says what is left once, keyboard keys are not shown, and "Attach files" is on the screen without scrolling. The rows stand above the cards: under them, "Attach files" was 104px below the edge of an iPhone SE.
4. **The language link at the bottom is not shown on a phone.** The top bar has the same choice.
5. **A test for a phone presses what a person presses**, at four sizes: 375 × 667, 375 × 547, 393 × 852 and 393 × 659. It fails when words spill out of a button, when two buttons overlap, or when the title is cut.
6. **The real Safari of an iPhone does the same in CI.** `iphone.yml` starts an iPhone 15 and an iPhone SE in the iOS Simulator on a Mac runner, opens the page of the pull request and presses +. It runs only when the page changes, and needs no model and no secret. Agent testers stays a run by hand: its agent looks for new faults on the live site.
7. **A HEIC photo becomes a JPEG in the page** where the browser can open it, as Safari can. No model reads HEIC.

## Considered options

- **Move the sheet out of the message box.** Rejected: the UI kit places it, and the rule was ours.
- **Compare screenshots.** Rejected: they change with every font and every word. The overlap check names the two buttons.
- **Agent testers on every pull request.** Rejected: it opens the live site, not the change, and an agent's opinion cannot block a merge.

## Consequences

- A pull request that changes the page waits for a Mac runner, a few minutes more.
- On a CI Mac the simulator is often too slow, and Safari never opens the page. That says nothing about the change, so the run warns and goes on. It fails when the page is wrong on one phone, or when neither phone opened it. Before 2026-12-24 a slow simulator failed the run, and every pull request behind it waited for a person.
- The simulator has no camera, so the photo picker is pressed only in Chrome.
- The device preview of Flisk Browser showed the whole screen height too. It is fixed in flisk-sh/browser.

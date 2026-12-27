---
status: accepted
---
# The home page shows what Chat can do, in the style of the Flisk family

## Context

On 2026-12-27 Albert asked for chat.flisk.si in the style that [Inference](https://inference.flisk.si) got that day: paper, a dotted ground, pixel letters, wires that carry a request. The page has to show that Chat does more now, "like it's connecting everything": labs, homework, long tasks.

The old first screen had a title, a box and four examples on a black planet. It did not say that Chat solves homework, writes lab reports, edits PDFs or changes code. A visitor had to find that in the ⌘K menu.

The code was read first, because the page may only promise what works. Five things differ from what one would expect:

| Asked or expected | What the code does | What the page says |
| --- | --- | --- |
| Long-running tasks | One request, at most 8 steps on the free AI, 16 on an own one. "Take your time" lives in the open tab. Work of days goes to Flisk Code ([0023](0023-chat-recommends-flisk-code-for-big-work.md)) | "Keep the tab open", "Work that takes days: Flisk Code" |
| Labs | Reports, tables and house plans work. A lab that needs a desktop program does not ([0015](0015-a-lab-that-needs-a-desktop-program.md)) | "An Archicad file: not yet" |
| Connecting everything | GitHub, Linear, Platform, own AI keys, own computers | Those ten, and "Google Drive, Slack, Notion: not yet" |
| Changing code | Only on the Chat page of a project in Platform, one pull request after a yes ([0028](0028-chat-works-on-the-code-of-a-project.md)) | The same words |
| A house plan | Needs a Daytona account | "on your Daytona" |

## Decision

1. **The page is still the chat.** The message box is the same one, on the first screen, ready to type in. The new parts stand beside and under it while the chat is empty, and go with the first message. A window on another site (`/embed`) does not have them.
2. **Eight kinds of work beside the box.** A line runs from the box through a glass speech bubble to one kind after another. Pressing one puts the words in the box or opens the right window. Nothing starts without the person.
3. **Under it, six sections:** all of it with three examples each, a lab with its table, long jobs step by step, what can be connected, the free day in numbers, and what is kept and what it cannot do.
4. **Every number is compared with the code** in `test/home-page.test.js`: limits, steps, pictures a day, the homework result, the worked-out lab. The 30 files of one change are the exception: flisk-connectors holds that limit (0028).
5. **Light or dark like the device is the look for a person who never chose one.** Light and dark are paper and ink in the whole app, not only on this page. Earth stays, as a choice in the same menu, and for everybody who chose it. `/classic` does not change.
6. **The shared Flisk footer** ends the page. The app covers `<body>`, so the page takes the footer in, and gives it back when a chat opens.
7. **The colour of Chat is a sunset orange.** Host is blue, Fleet green, Ads indigo and Inference magenta.
8. **All twelve languages.** The words are in `src/i18n-home.js`, one line per text.

![The home page on a computer, light and dark](0032-2-after-desktop.jpg)

## Considered options

- **A separate landing page, with the chat behind a button.** Rejected: 74% of visitors left the first screen in November, and one more press would cost more of them.
- **The planet as the ground of the new page.** Kept as a choice. As the default it makes long text hard to read, and no sister site has it.
- **A picture instead of three.js for the bubble.** That picture is what stands there until three.js has loaded, and without WebGL. The script is our own copy, loads after the page and is about 150 KB.
- **Pixel letters from Google Fonts at run time.** Rejected: four small files in the page need no other server.

## Consequences

- Who was used to the black planet without having chosen it sees a light or dark page now, and can pick Earth in the look menu.
- A new ability belongs in `web/src/home/data.js`, and its words in `src/i18n-home.js`. The test names a missing one.
- The translations were written by a machine and not read by a person who speaks each language.
- A guest with no chats starts with the side bar closed, so that the page has the room.

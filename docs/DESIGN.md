# Design of Flisk Chat

How a chat screen has to look. The [design principles of Flisk](https://github.com/flisk-sh/.github/blob/main/docs/DESIGN.md) hold too. This page wins where they differ. Read it before you change what a person sees.

## An answer is for reading

1. **On a phone the words get the whole width**: 16px at each side and nothing else. No picture beside them, no indent of a bubble.
2. **17px words on a phone, never under 16px.** Headings are 20px and bold. A table may be 15px.
3. **Each step of a calculation has its own line.** Markdown joins lines; `keepLines` keeps them apart.
4. **A number is never broken in two.** "10…15" and "≥ 0,50" stay on one line.
5. **A wide table scrolls by itself.** The words around it never move and are never cut off.
6. **Nothing bright lies behind words.** The planet of the Earth look is for the first screen. In a conversation it is nearly black.
7. **No name of a model or a tool** in an answer for a student. What is happening is said in plain words ([ADR 0019](adr/0019-homework-says-what-it-does-and-goes-part-by-part.md)).
8. **No label ends in "…"** at 390px. Shorten the words, not the box.

## The home page

1. **The message box comes first**, on every screen. What Chat can do stands beside and under it ([ADR 0032](adr/0032-the-home-page-shows-what-chat-can-do.md)).
2. **Only what works today is on it**, and `test/home-page.test.js` compares each number with the code.
3. **Pixel letters are for one short phrase or a number**, never for a sentence to read.
4. **Light and dark are paper and ink**, with sunset orange for the one thing that matters.

## Phone first

- The shared Flisk bar takes 65px of every phone. Look at the page with it: a test without it said that the title was fine while it lay under the top bar.
- One thing to do on the first screen, and it is visible without scrolling ([ADR 0018](adr/0018-a-phone-screen-is-tested-by-pressing-it.md)).
- A panel that opens never stands half over a title.
- Anything to press is 44px high. No keyboard keys on a touch screen.

## Before you say it is done

1. Take a picture of **every** screen of the way with a **real long answer**: before, during, the middle, the table, the end. At 390px, 320px and 1280px.
2. Read each picture as the person would. "The part I fixed is fixed" is not the question. "Can I read this in a bus?" is.
3. What you see wrong and do not fix goes into the message to the owner, in words.
4. Put the pictures before and after in the pull request.

The rules come from testers: ADR [0011](adr/0011-lab-work-and-tables.md), 0018, 0019, and the review of 2026-12-24, when an answer had 248 of 390px and was called unreadable. `test/homework-page.test.js` checks 1 to 7.

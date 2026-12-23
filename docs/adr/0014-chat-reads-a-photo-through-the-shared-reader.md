---
status: proposed
---
# Chat reads a photo through the shared reader, and does not grow its own

Proposed. It follows connectors ADR 0146 ("Reading a page"), which holds the design and the measurements. Nothing here is built.

## Context

[0007](0007-homework-from-photos.md) to [0012](0012-homework-quality-mark.md) built homework from photos inside chat: its own list of vision models, its own way to make photos smaller, its own task set. That ignored what the other repositories are for. connectors is where reading a document belongs (its ADR 0111). studio is where photos are prepared. inference has a vision route. The owner drew what he wanted instead: read the page first, then give it to an AI.

Four drawings, in the order they were made:

![1. Before: only a vision model reads a photo, and only on request](0014-1-before.svg)

![2. Now: what 0007 to 0012 added, all inside chat](0014-2-now.svg)

![3. The owner's first idea: studio prepares, connectors picks one of four readers, an AI solves from the structure](0014-3-asked.svg)

![4. After the critique: the reader runs in the page, fleet is a button, the Linux in the tab is not a reader](0014-4-decided.svg)

Drawing 3 was read by four critics against the code. What changed, and why:

| In drawing 3 | In drawing 4 | Why |
| --- | --- | --- |
| A connectors Worker picks the reader | A file of the connectors package picks it, in the page | The first reader runs in the browser. A Worker cannot pick it, and would get the photo first |
| The Linux in the tab is reader 2 | It is not a reader | The same engine in an emulator: slower, less memory, fails where the page fails |
| fleet is reader 3 | A button | It costs the person money and sends the photo to a company they chose once, for another purpose |
| "The photo does not leave the device" | True for the reading step only | The AI that solves gets the text, and the drawings as pictures |
| Homework is the first user | Printed text is; homework is the last | Tesseract reads no formulas and no drawings. 0007 rejected it for that, and nothing was measured since |
| One file of rules for every fallback | A register in each repository ([0013](0013-fallback-register.md)), and one shared file for reading a page only | The orders have no common shape, and the repositories deploy apart |

## Decision

1. **Chat does not get an OCR engine, and no new list of models for reading.** It uses the reader of the connectors package when that exists.
2. **Homework stays as 0007 has it**, with a vision model that reads and solves in one step, until the measurement G7 of connectors ADR 0146 says that reading first is not worse.
3. **"Read the text" is the first to move** to the reader on the device, when G2, G4 and G6 pass.
4. **One order of vision models.** `src/see.js` and `src/photo-model.js` take theirs from the shared rules. Until then no third list is added in chat.
5. **The page says, per photo, who read it**: on the phone, or sent to an AI.
6. **A reader on the device gets the photo as it was taken.** The smaller copy of [0008](0008-photos-are-shrunk-in-the-page.md) is for a model.
7. **Before any of this, the task set of [0012](0012-homework-quality-mark.md) is run once on today's path.** Without that number nothing can be compared.

## Considered options

- **Build drawing 3 as it was.** Rejected for the reasons in the table.
- **Keep everything in chat, as 0007 to 0012 did.** Rejected: code and build would each write it again.
- **Drop homework until the reader exists.** Rejected: it is merged, switched off, and its vision path is the baseline every reader is compared with.

## Consequences

- Chat waits for connectors and studio for anything new in reading. That is slower than doing it here.
- The owner's thoughts that the critics kept are in connectors ADR 0146: one page format, a table cell that is empty is a fact, a figure stays a picture, "not read" is said and never filled in, a step is built only with a number.
- Left for later, each with its own measurement first: a reader in the Linux in the tab, heavier engines on a fleet computer, re-reading one doubtful block, automatic straightening in studio.

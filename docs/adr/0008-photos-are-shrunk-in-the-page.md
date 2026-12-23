---
status: accepted
---
# Ten files, and photos are made smaller in the page

## Context

Chat took 3 files, 5 MB together. A phone photo is 3 to 6 MB, so two pages of a workbook did not fit, and a photo over about 1 MB was not shown to the model at all. Homework is often 6 to 10 pages.

The server cannot simply take more. The Worker runs on the free plan with about 10 ms of CPU per request, and reading the request body is part of it: 4 MB of base64 takes about 3 to 4 ms.

## Decision

1. **Up to 10 files.** The total stays 5 MB.
2. **The page makes a big photo smaller before it is attached** (`web/src/shrink-photo.js`): JPEG, longest side 2600 px at most. All photos together aim at 3 MB. One photo may use up to 900 KB, so a single photo of several sheets stays readable, and every free slot keeps 250 KB for the pages still to come.
3. **Left as they are**: a photo that is already small enough, a picture with transparent parts, and anything the browser cannot open (HEIC in Chrome).

## Considered options

- **Raise the total to 30 MB.** Rejected: the Worker would run out of CPU and the answer would end with no word, which [0009](0009-an-answer-never-ends-in-silence.md) is about.
- **Upload each photo on its own and keep it on the server.** Rejected: private photos would need storage, deletion and more requests a day.
- **One small size for every photo.** Rejected: six sheets on one photo become unreadable.

## Consequences

- A photo sent to a computer or a plugin is the smaller one too. Someone who needs the original pixels attaches a PNG with transparency, or a file under 900 KB.
- `/classic` takes 10 files but does not shrink them.
- The smaller copy is for a model. A reader on the device, when there is one, gets the photo as it was taken: 2600 px is too few for small print, and far too few for four sheets on one photo ([0014](0014-chat-reads-a-photo-through-the-shared-reader.md)).

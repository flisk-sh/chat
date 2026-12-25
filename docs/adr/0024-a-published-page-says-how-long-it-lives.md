---
status: proposed
---
# A published page says how long it lives, is not for search engines, and its form never pretends

## Context

Three questions about `/s/<id>` pages were never written down, and testers opened an issue for each: how long a page stays (#802), whether Google may find it (#605), and what its form does (#801, #751).

What the code does today: a page is kept 7 days. "Keep this page" keeps 5 pages a person: a guest's for 90 days, a signed-in person's with no end (`src/keep.js`). `robots.txt` closes `/s/` and each page says `noindex`. A form saves nothing. The model is told so in one case only, a show-only website with an order or contact form (`src/prompt.js`).

An invitation for a party in 18 days was published for 7. Its form answered "We'll save you a seat", and nobody was told.

## Decision

1. **7 days stays the default**, and Keep stays the way to make it longer. Pages nobody wants go away by themselves.
2. **When the request names a day after the page ends, the answer says so in one sentence, next to Keep.** Code compares the dates, not the model. Chat does not press Keep for the person, because there are only five places.
3. **Published pages stay out of search engines.** Most are a first try, and some hold a name and an address. A person who wants to be found takes the page to a host of their own.
4. **A form does one of two things.** It opens the visitor's own mail or phone with the message written, when the person gave an address or a number. Or it says on the page that it is an example and sends nothing. It never says "saved", "sent" or "we'll save you a seat". This is checked in code before publishing, like the other checks in `src/loop.js`.

## Considered options

- **Keep every page for good.** Rejected: storage has no end, and a forgotten page with a name on it stays public.
- **Store the answers of forms in chat.** Not now. It means other people's data, a place to read it and a limit against spam. It needs its own decision, and a line in PRIVACY.md.
- **Let search engines read kept pages.** Rejected for now: chat's address would stand behind pages nobody checked.

## Consequences

- An invitation can still end before its day when the person ignores the sentence.
- The check on forms reads words on the page, so it will miss some and must be tested in more than English.

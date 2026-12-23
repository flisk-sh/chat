---
status: accepted
---
# Chat does what the person asks, and never swaps in something else

## Context

On 2026-12-23 a person asked "more red" for a bakery menu page. Chat drew a green page and answered "Your bakery menu is live with more red". The ready layouts had four accents and no red, so the model picked green, and the code accepted it. The person got the wrong page and a false statement about it.

A ready layout is a shortcut that saves tokens and makes a small model's page look finished. It must not limit what a person can have.

## Decision

1. **What the person asked for wins** over a layout's default, a fixed list and a house style. This is for every model that works on a person's request, and for every agent that changes chat.
2. **No closed list for a free choice.** Where a person can name any value (a colour, a name, a price, a currency), chat takes any value. A list of names may be a convenience, never the limit. A colour is a name or any `#rrggbb`; chat derives the readable text colours from it, so a page stays legible without refusing the colour.
3. **When the shortcut cannot say it, leave the shortcut.** A change the `site` or `shop` fields cannot express is made by writing the page itself.
4. **Never claim a change that was not made.** The reply says what really changed. When chat cannot do a thing, it says so in that reply.

## Considered options

- **Add red to the list.** Rejected: the next colour outside the list fails the same way.
- **Always let the model write the whole HTML.** Rejected: slower, many more tokens, and a small free model makes a worse page. The layouts stay as the first choice.
- **Ask the person to pick from the list.** Rejected: they already said what they want.

## Consequences

- A new ready layout takes the person's colour, and a test shows it.
- A new fixed list that stands between a person and their words is a bug.
- Rules 3 and 4 are instructions to the model (`SITE_HELP`); no code proves a reply is true. Writing a whole page needs a computer, so where there is none, rule 4 applies.

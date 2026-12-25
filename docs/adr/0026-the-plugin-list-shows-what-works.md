---
status: proposed
---
# The plugin list shows what works, and "Soon" goes away

## Context

Plugins lists 54 entries. 25 of them say "Soon" and cannot be pressed. They were listed on 2026-11-24 to show the plan. For six photo and PDF tools chat already understands the request ("make this a pdf", "delete page 3") and has nothing that does it, so the answer is "not in Flisk Chat yet".

[PRODUCT.md](../PRODUCT.md) says that no press does nothing. On a phone the person scrolls past 25 of them.

## Decision

1. **The list shows only what works**, for a guest or after a sign-in. An entry returns on the day it works.
2. **The plan lives in GitHub issues**, not in the page. `plugins/catalog.json` keeps the entries, because the words for a request are there.
3. **Asking for one still gets an honest answer**: it is not here yet, and what chat can do instead.
4. **The order of building is by who comes to chat**: first the PDF tools (photo to PDF, split, reorder), because a student with a phone needs them for homework. Then trim, upscale and erase. They run in the person's browser, so no file leaves it.
5. **Tools for developers and for Flisk's own services are not built as plugins** until somebody asks: Flisk CLI, Fleet, Agents, Labs, Demos, Emoji ranker, Helpdock, README score, SEO check, Analytics, Toolradar, Pages, Flisk bar. Their issues are closed with this link.
6. **Drive, Slack, Notion and Commerce** come through connectors.flisk.si and are listed when the person can connect them there.

## Considered options

- **Keep "Soon".** Rejected: a month later none of the 25 has come, and half the list is a promise.
- **Build all 25.** Rejected: most have no person who asked.

## Consequences

- The list is half as long. Nothing that works today is removed.

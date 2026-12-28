---
status: accepted
---
# Search answers the web searches of Chat

## Context

Chat had its own web search: six outside sources, a ranking and a cache. Search started as a copy of it and has grown since. A signed-in visitor already searches through Connectors, which asks Search. Two copies have different rules about what is left out, and a rule added in one does not reach the other. Search decided in [its ADR 0009](https://github.com/flisk-sh/search/blob/main/docs/adr/0009-flisk-sites-get-outside-results-from-search.md) that Flisk sites get outside results from it.

## Decision

1. **Chat asks the tool `search_web` of search.flisk.si.** Its own sources, ranking and cache are removed.
2. **It asks for all sources of Search,** the general web index (SearXNG and DuckDuckGo) included, for guests as well as for signed-in visitors. Changed by the owner on 2026-12-28: the first version asked for the open sources only, and guests found less.
3. **When Search does not answer,** Chat says so. It does not ask the sources itself.
4. **Looking up a fact in Wikipedia stays in Chat.** It is one source and needs whole paragraphs.

## Considered options

- **Keep the copy.** Rejected: every rule has to be written twice.
- **Ask for the open sources only** (`sources: "open"`). Live for part of an hour on 2026-12-28, then dropped: people could find less.

## Consequences

- One place to change a source or a rule.
- Guests and signed-in visitors get results from the same sources.
- The engines behind the general web index have terms of their own for passing results on. `sources: "open"` in Search leaves them out, if that is ever needed.
- The public API of Search still leaves these sources out.
- Each search is one more request to a Worker of ours. Search keeps answers for up to an hour.
- When Search is down, Chat has no web search.

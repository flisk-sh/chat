---
status: accepted
---
# Search answers the web searches of Chat

## Context

Chat had its own web search: six outside sources, a ranking and a cache. Search started as a copy of it and has grown since. A signed-in visitor already searches through Connectors, which asks Search. Two copies have different rules about what is left out, and a rule added in one does not reach the other. Search decided in [its ADR 0009](https://github.com/flisk-sh/search/blob/main/docs/adr/0009-flisk-sites-get-outside-results-from-search.md) that Flisk sites get outside results from it.

## Decision

1. **Chat asks the tool `search_web` of search.flisk.si.** Its own sources, ranking and cache are removed.
2. **It asks for the open sources only** (`sources: "open"`): Wikipedia, Hacker News, GitHub, Stack Overflow, arXiv and Flisk's own indexes. The terms of the general web index do not let us pass its results on.
3. **When Search does not answer,** Chat says so. It does not ask the sources itself.
4. **Looking up a fact in Wikipedia stays in Chat.** It is one source and needs whole paragraphs.

## Considered options

- **Keep the copy.** Rejected: every rule has to be written twice.
- **Ask Search for all its sources.** Rejected because of their terms.

## Consequences

- One place to change a source or a rule.
- A guest's search can find less for everyday questions, because Chat used to ask DuckDuckGo too, when it answered.
- A visitor who is signed in still gets results of the general web index through Connectors. Whether that stays is open.
- Each search is one more request to a Worker of ours. Search keeps answers for up to an hour.
- When Search is down, Chat has no web search.

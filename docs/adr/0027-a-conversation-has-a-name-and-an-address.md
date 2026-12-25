---
status: proposed
---
# A conversation shows its name in the tab and its address in the bar

## Context

The address stays `/` and the tab stays "Flisk Chat" in every conversation (#642), so two open chats look the same and Back does not return to the last one. The way in exists: `/#chat=<id>` opens a saved chat, and changing the language uses it. The page never writes it itself.

Conversations are kept in the person's browser ([0005](0005-no-stored-id-before-first-use.md)). The part after `#` is never sent to a server.

## Decision

1. **The tab shows the name of the chat**, then "Flisk Chat". A new chat shows the usual title.
2. **The address becomes `/#chat=<id>` when the first answer is saved**, and changes with the open chat. Back and Forward move between chats. New chat goes to `/`.
3. **It is not a link to share.** It opens only in the browser that has the chat. In any other browser the page says so in one sentence and offers a new chat.
4. **Nothing about it is sent or counted.**

## Considered options

- **`/c/<id>` with the chat on the server.** Rejected: conversations would have to be stored there.
- **Only the title.** Rejected: a reload and Back would still depend on luck.

## Consequences

- The name of a chat is seen in the tab and in the history of the browser. On a shared computer that is new.

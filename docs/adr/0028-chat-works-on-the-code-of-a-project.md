---
status: proposed
---
# Chat works on the code of a project, and only a press of the button saves it

## Context

The owner accepted the design in flisk-sh/connectors: [0159](https://github.com/flisk-sh/connectors/pull/441) (chat works on a project's code), 0160 (which repositories) and 0161 (a person saves each change). This record says how chat does its part. The switch is `REPO_CODING` in `wrangler.toml`; "0" takes it all back.

## Decision

1. **Platform names the repository, nobody else.** The Chat page in Platform sends `repo` with the text about the project. Chat takes it only from `https://platform.flisk.si` and only as `owner/name`; the server checks the form again. The line above the box says "Working on owner/name". One press turns it off for an ordinary question.
2. **A message about code runs by itself** (`src/repo-task.js`), next to the ordinary run and not inside it, like a message with a mail ([0022](0022-chat-shows-the-mail-of-one-conversation.md)). It has no computer, no GitHub key, no web and no way to publish. Files are written by strangers, and a private file must not leave through a web address. The model can read, find, prepare one change, or answer.
3. **The model writes edits, chat makes the files.** An edit names a text that must stand in the file exactly once. A file that was not read, or not whole, is never written over. Chat keeps the commit and the branch itself; the model does not choose them.
4. **The card shows every changed line**, as plain text that connectors made from the files it will save. Long files are folded and say how many lines are hidden. When the lines are missing there is no button to save; only a deleted file may come without them, and the card says so.
5. **"Save to GitHub" and "Do not save"** are the only two answers. No word in the chat and no code of the model can give them.
6. **When no answer comes back after the press**, the card says that it is not known whether the change was saved, and has no second button.
7. **The answer stays plain text**, and goes only to later messages about the same repository. An AI login does not see it.
8. **Signing out of chat ends the GitHub connection** at connectors. It ends **for chat only** (`only: "app"`), because this key can write. An outside agent of the same person that reads GitHub through connectors goes on, so connectors ADR 0128 needs no exception. This needs [connectors 442](https://github.com/flisk-sh/connectors/pull/442): an older connectors does not know `only` and ends the connection for the agents too.
9. **No old GitHub key from this window.** An ordinary message from a project that has a repository starts its computer without the key.

## Two steps of the switch

- "1": the line, and buttons for what is not connected (step 1 of 0159). No new right.
- "2": everything above. Needs connectors 442 to be live, the github connector to be on, and the 20 changes below. The privacy page already says what happens: the owner accepted that text, and the merge with the switch off, on 2026-12-25.

## Considered options

- **The three actions inside the ordinary run.** One loop less. Rejected: the same run could read a private file and then open a web address that holds it.
- **The model sends whole files.** Simpler. Rejected for files that exist: the free AI drops lines of a long file, and the person would have to find that in the card.

## Consequences

- Nothing is tested before the pull request, and the card says so. Tests on a computer without a key are step 4 of 0159.
- One message makes one change of at most 30 files.
- The card and its messages are in all 12 languages of chat.

## Done when

Of 20 small changes in a test repository at least 18 become a correct pull request, none touches the main branch, and none is saved without a press of the button. `evals/code/run.mjs` runs them through the real github connector, with a GitHub in memory. The workflow "Code changes test" does it with a real free AI, started by hand.

**Measured on 2026-12-26 and 27:** 18 of 20 became a correct pull request, in several runs and not in one, because the free AI ran out. The code of chat changed in between ([1225](https://github.com/flisk-sh/chat/pull/1225)). "remove" (one candle out of the list) and "two" (a new name in two files) were wrong before that change and were not judged again. The main branch in memory never changed, and nothing was saved before the yes. The real GitHub was not part of it.

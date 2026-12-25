---
status: accepted
---
# Chat recommends Flisk Code for big work, and the work goes along

Asked for by the owner on 2026-12-25: when a task is too big for chat, chat should say so inside the conversation and recommend that the person installs Flisk Code on their own computer; and chat and Flisk Code should have parity. Steps 1 and 2 of point 7 are built; step 2 has not been tried on a real Mac yet.

## In short

- **They are not the same program.** Chat is a page: open it and ask, also from a phone. [Flisk Code](https://github.com/flisk-sh/code) is an app: it works in a folder on the person's own computer, for as long as it takes.
- **Parity means that nothing is lost on the way from one to the other.** It does not mean the same list of features in both.
- **Chat recommends, the person decides.** One card, only when the work does not fit in chat, and never instead of the part chat can do.

The owner accepted this on 2026-12-25, with this meaning of parity. The same day the owner chose to start with steps 1 and 2.

## Context

Some work does not fit in chat:

| | Chat today | Flisk Code today (v0.3.0) |
| --- | --- | --- |
| Where it runs | A Linux computer rented for one task, then stopped | The person's Mac or Linux computer |
| How long | One request: 8 steps on a free model, 16 on the person's own, 20 with GitHub | 50 steps for a message, then "continue"; Factory for work of days |
| Files | What was attached; files on the computer are gone at the end | The folder the person chose, and they stay |
| Programs | What installs on Linux | What the person already has |
| To start | Open the page | macOS 13 or Linux, an install, and a provider key or a sign-in |
| Asks before it acts | Before it writes to an account | Before each change and command, unless Autopilot is on |

The case that led here is the university lab of [0015](0015-a-lab-that-needs-a-desktop-program.md): a real Archicad file. Archicad has no Linux version, and Daytona refused a Windows computer on 2026-12-25 (no quota for it). The program can run on the person's own Mac.

When chat runs out of steps today, it says "Ask again with a smaller first part" (`src/loop.js`). For work that is really big, that advice does not help, and chat never mentions Flisk Code.

One half of the way exists. The Mac app opens `flisk-code://new?q=<text>`: a new task with the text in its box, at most 20,000 characters, never sent by itself. It is in v0.3.0.

## Decision

1. **Chat recommends Flisk Code when the work does not fit.** One of these must be true, and code decides it, not the mood of the model:
   - the run ended because the steps ran out, and the task was not a question;
   - the task needs a program that has no Linux version;
   - the task is about a folder or a project on the person's own computer;
   - the person asks for it.

   Never for homework from photos, a question, a page or a small app. Those are chat's own work.
2. **Chat does its part first.** It makes what it can, says what is missing, and only then shows the card. "Install something" is never the whole answer.
3. **The recommendation is one card in the conversation.** It says why this work is too big for chat, in one sentence about this task; the word "Recommended"; what is needed; and the buttons of the table. It comes once in a conversation. Closing it is remembered in the browser.

   | The person is on | The card offers |
   | --- | --- |
   | A Mac | The install line, "Copy the install line" and "Open in Flisk Code" |
   | Linux | The two install commands, and "Copy the task" |
   | A phone or tablet | "Copy the task", and the address code.flisk.si to open on a computer |
   | Windows | No recommendation to install: there is no version. Chat says so, and offers a smaller first part |

   A page cannot know whether an app is installed, so both Mac buttons are always there.
4. **The work goes along: a handoff.** Chat writes one plain text: the goal in the person's words, what is done with its links, what is left, what the person decided, and which files to attach again. The person can read and change it before it leaves. "Open in Flisk Code" sends it through the link above; "Copy the task" is the same text.
   - It holds no key, token or mail, and no file.
   - Words that came from a web page, a file or a mail are marked as such. In Flisk Code they stand next to a shell, so the receiving side stays in Co-pilot. A link never turns on Autopilot and never sends.
5. **Parity is these six things.** Each is checked with one real task done in both.

   | | The same in both | Today |
   | --- | --- | --- |
   | The task | Moves over with its goal, results and decisions | No: copied by hand |
   | The account | One Flisk sign-in, and the free model works with it | No: Flisk Code asks for a key to be pasted |
   | The free model | The same default, by the same name | Partly: both go through flisk-inference |
   | Connectors | Connected once, seen in both | No: Flisk Code has maps and weather, and one MCP server for Claude |
   | The language | The page and the answers in the person's language | Chat yes; no language setting was found in Flisk Code |
   | The manners | Asks before it acts, says what it did, never says "done" when a file is missing | Written down in both, not compared |

6. **These stay different on purpose.** Chat gets no access to a person's disk. Flisk Code gets no homework, shop, voice or guest mode. Neither copies the other's screens or code: what both need lives in flisk-inference, connectors or login.
7. **Order of work.** Each step starts when the one before has its number.

   | | Step | Where | Done when |
   | --- | --- | --- | --- |
   | 1 | The card with "Copy the task" and the download | chat | Out of 20 big and 20 small tasks, the card shows on at least 18 big ones and on no small one |
   | 2 | "Open in Flisk Code" | chat | On a real Mac the task stands in the box, and nothing was sent |
   | 3 | Signing in instead of pasting a key | code, login, inference | A new person gets from the card to a first answer without seeing a key |
   | 4 | A Mac app that opens without a terminal command (signed and notarized) | code | It opens after a normal download |
   | 5 | Connectors and language | code, connectors | The six rows above are true, each shown with a task |

   Step 3 is live since 2026-12-25 (flisk-sh/code ADR-170). Until step 4 is done, the card says plainly that it is early software, and on a Mac it shows the one line for Terminal that installs it.

## What this changes in earlier decisions

- [0015](0015-a-lab-that-needs-a-desktop-program.md) and connectors ADR 0148 say that a task must not need a person's computer to be on. **That stays the first choice.** This is the way out when there is no Linux way, which is step 5 of 0015: the person starts it on their computer, and chat does not reach into it.
- [0021](0021-chat-draws-a-house-itself.md) stays: chat draws the house by itself in a minute.
- The organisation's ADR 0003 puts Code among the tools for developers. The card will also reach students and owners of small shops. That is why steps 3 and 4 come before any wider recommendation.

## Considered options

- **Make chat do everything.** Rejected: a request of a free Worker is short and allows 50 calls to other services. More steps do not bring Archicad or the person's folder.
- **Make them one product with the same features.** Rejected: two copies of each feature, and a person with a phone gains nothing from a folder and a shell.
- **Put Flisk Code in the browser (code ADR 0124).** Not now: it is a draft, its launch is blocked until computers can be tied to a person, and it would again run on Linux.
- **Only a link in the footer.** Rejected: the person needs it when the work stops, with the work in hand.
- **Let the model decide when to recommend.** Rejected: a small model would send people away from work chat can do.
- **Let chat control Flisk Code on the person's computer.** Rejected: a web page that can start commands on a computer is a way in for anybody who can write on a page chat reads.

## Consequences

- People will be sent to an app that today needs a pasted key and a terminal command. Many will stop there. This is counted from step 1: card shown, button pressed. The text of the task is never counted.
- The message for a run that ran out of steps changes, in every language file.
- The files a person attached do not go along: a link carries only text.
- The privacy page gets one sentence: the handoff goes from the browser to the app on the same computer, not through a Flisk server.
- Whether Flisk Code can drive Archicad by itself has not been tried. The first time, on 2026-12-22, it was Claude Code. The card must not promise it.

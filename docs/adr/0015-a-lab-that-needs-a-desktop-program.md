---
status: proposed
---
# A lab that needs a desktop program is a long job with the person's steps named first

Proposed. What is built so far is under "Where it stands". The parts that touch accounts, mail and a person's computer are decided in connectors ADR 0147 and 0148.

## Context

On 2026-12-22 and 23 an agent did a university lab for the owner on his Mac: individual task 14, a one-storey house modelled in Archicad, with a `.pln` file, a floor plan and two views to hand in. It was done in Claude Code, not in chat. Chat cannot do it: a task in chat is one request with at most 8 steps.

What it took, read from the two sessions:

| | Installing Archicad | The lab |
| --- | --- | --- |
| Time on the clock | 2 h 19 min | over 24 h |
| Time working | about 34 min | about 2 h 45 min |
| Agent actions | 112 | 675 |
| Times the person stepped in | 3 | 3 |

![1. How it went: the person did the account, the confirmation mail, the administrator password, the licence and the trial; the agent downloaded, built the model with code and clicked through Archicad](0015-1-how-it-was.svg)

- **The person stepped in where only a person can**: signing in, a confirmation mail, the administrator password, "I accept", the trial.
- **Code made the model** (ifcopenshell, Blender), not clicks. Archicad was needed to open that model and save a `.pln`.
- **Archicad was driven with pictures of the screen**, about 700 actions. One dialog was missed and the project closed unsaved. Its API was never tried.
- **The teacher had to agree seven values.** The teacher was busy, and the agent chose them.
- **Archicad has no Linux version.**

The owner asked for chat to do such labs by itself: a Flisk mail address that signs up anywhere, a Linux with the program, Flisk Control to drive it, also on Linux and with no window.

![2. The first proposal: a long job, a mailbox, three kinds of computer, Flisk Control as hands](0015-2-proposed.svg)

Two critics read that against the code, one for whether it works, one for safety and rules.

The critics put the person's own Mac first, because Archicad has no Linux version. The owner decided otherwise: **Linux, with no monitor**. A lab must not need a person's computer to be on, and Archicad is one example of many programs.

![3. The decision: a Linux computer from fleet with a screen in memory, Flisk Control for Linux as the hands, and the order of work](0015-3-after-critique.svg)

| Asked | Decided | Why |
| --- | --- | --- |
| A Linux with the program | A Linux computer from fleet with a screen in memory | The owner's decision. Archicad itself has no Linux version: whether it runs there through a Windows layer is tried once |
| Sign up anywhere with a Flisk address | Only on a site the person named, with their yes | An address whose operator reads the mail is a disposable mailbox; sites block those |
| Flisk Control drives the program | Yes: the program's API or script first, then its buttons by name, then a picture | 700 clicks against a handful of calls; a click cannot tell if it worked |
| Flisk Control for Linux, with no window | Built first: a command-line tool, tested on a real program (flisk-sh/control#36) | It is what lets fleet stay as it is: fleet already runs commands |
| "It is an AI, it must do everything" | A list of what it does and what it refuses | People can rely on it because of the second list |

## Decision

1. **Such a lab is a job that lives for hours or days**, not a chat answer. It runs in bot, which already keeps a job between runs, with one new state: waiting for the person. Chat starts it, shows it and carries the questions.
2. **Everything the person or the teacher must do or decide is listed before the work starts**: the account, the licence and which kind, each value the task says to agree with the teacher. The job does not start the program until the licence question is answered.
3. **A question waits as long as it takes.** It has one sentence and buttons, and can be answered from a phone.
4. **Everything runs on a Linux computer from fleet.** Whatever can be made with code is made with code. A program with a window runs there on a screen in memory, driven by Flisk Control for Linux (connectors ADR 0148).
5. **The finished work is checked against the points of the task**, one line each: done, not done, decided by the AI. Chat never says "done" while a required file is missing.
6. **Files are handed over as links**, not as mail.
7. **What chat does not do in a lab**:
   - accept terms or a licence, pass a bot check, type a password;
   - get around a demo mode, or start a trial again;
   - choose a value the task says the teacher must agree: it waits, or marks it "not decided";
   - write the student's name, group or signature, or say it is the student.
8. **Every lab comes with a note of what the AI did and what it decided**, for the student to give to the teacher. "Do it with me" is offered before "do it for me".
9. **Order of work.** Each step starts only when the one before has its number.
   1. Flisk Control for Linux. Done as a first version: a real program on a screen with no monitor, its buttons pressed by name, the result read back.
   2. The job with its list of questions, its waiting state and its check, in bot.
   3. The mailbox of connectors ADR 0147.
   4. Programs with windows on that Linux computer: first a design program made for Linux (FreeCAD) that opens the model and saves a plan and views; then Archicad through a Windows layer, tried once and written down.
   5. A person's own computer, only for a program that has no way to run on Linux.

## Where it stands (2026-12-25)

| Step | State |
| --- | --- |
| 1. Flisk Control for Linux | Works (flisk-sh/control#36) |
| 2. The long job, its questions and its check | Written and tested with a stand-in worker (flisk-sh/bot#100). Closed until chat has a key to call it; it does not collect files yet. On 2026-12-24 the live bot could not start any computer ("no provider could start a pod"): its fleet login needs a provider that works, and the owner has to connect it |
| 3. The mailbox | On since 2026-12-24 at mail.flisk.si, with 40 addresses made ahead; a real mail arrived whole. Chat shows the mail of one conversation to signed-in people since 2026-12-25 ([0022](0022-chat-shows-the-mail-of-one-conversation.md)) |
| 4a. A design program on Linux | Works. A plain description of a house becomes all the drawings on a fresh Daytona computer in 61 seconds (flisk-sh/control#40). Chat is to do this itself and not through the long job, because nothing in it waits for a person; that is live since 2026-12-25 and has its own decision ([0021](0021-chat-draws-a-house-itself.md)) |
| 4b. Archicad through a Windows layer | Not tried |

The house of task 14 went through 4a on a Linux computer with no monitor, in about a minute. The model was the one made with code on 2026-12-22, so this shows the drawing part and not the design part. On 2026-12-24 the same house was also drawn from a description in numbers (27 walls, 22 openings, 14 rooms). Those numbers were taken from the finished model, so it is not yet shown that chat can write them from the task:

| The task asks for | From Linux |
| --- | --- |
| The Archicad project (`.pln`) | no: a FreeCAD project instead |
| A floor plan with rooms, areas, axes and overall sizes | yes: 14 rooms, 121.0 m² in the model against 121.64 m² in the task, 18000 mm long |
| A 3D model with walls, openings and materials | yes: 118 elements |
| At least two views from outside | yes: four |
| An exploded view, if there is time | yes |

## Considered options

- **The person's own Mac first**, as the critics proposed. Rejected by the owner: a task must run without a person's computer.
- **Build all of drawing 2 at once.** Rejected: each part starts when the one before has its number.
- **Run the job inside chat's own request.** Rejected: 8 steps and one request against 787 actions and a day.
- **A new runner for long jobs.** Rejected: bot already keeps jobs in a database and wakes every five minutes.
- **Let the AI choose what the teacher did not answer**, as happened. Rejected: the task says those values are agreed with the teacher.

## Consequences

- A lab like this stays out of chat until step 2 exists. Today chat says so and offers what it can do: explain the task, plan it, make the model with code.
- Until Archicad is shown to run on Linux, a lab that must hand in a `.pln` can be done there up to that file: the model, the plan and the views come from Linux programs, and chat says which file it could not make.
- A fleet computer needs the person's own provider key, so a guest cannot start such a job.
- Whether a file made in a trial version opens in the teacher's education version is not checked. It is asked before the work starts.
- What the rules of Ukrainian universities say about work made with an AI has not been read in the original. It is read before step 2 ships.

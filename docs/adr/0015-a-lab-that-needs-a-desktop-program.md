---
status: proposed
---
# A lab that needs a desktop program is a long job with the person's steps named first

Proposed. Nothing here is built. The parts that touch accounts, mail and a person's computer are decided in connectors ADR 0147 and 0148.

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

![3. After the critique: what is built and in which order; a Linux build of Control, sign-ups anywhere and screen pictures are not](0015-3-after-critique.svg)

| Asked | Decided | Why |
| --- | --- | --- |
| A Linux with Archicad | The person's own Mac or Windows | The program does not run on Linux, and the licence is the person's |
| Sign up anywhere with a Flisk address | Only on a site the person named, with their yes | An address whose operator reads the mail is a disposable mailbox; sites block those |
| Flisk Control drives the program | The program's API first, Control for the rest | 700 clicks against a handful of calls; a click cannot tell if it worked |
| Flisk Control for Linux, with no window | Not built | A Linux with no screen has nothing to read |
| "It is an AI, it must do everything" | A list of what it does and what it refuses | People can rely on it because of the second list |

## Decision

1. **Such a lab is a job that lives for hours or days**, not a chat answer. It runs in bot, which already keeps a job between runs, with one new state: waiting for the person. Chat starts it, shows it and carries the questions.
2. **Everything the person or the teacher must do or decide is listed before the work starts**: the account, the licence and which kind, each value the task says to agree with the teacher. The job does not start the program until the licence question is answered.
3. **A question waits as long as it takes.** It has one sentence and buttons, and can be answered from a phone.
4. **Code first.** Whatever can be made with code is made on a Linux computer with no screen. The desktop program gets only the steps that need it.
5. **The finished work is checked against the points of the task**, one line each: done, not done, decided by the AI. Chat never says "done" while a required file is missing.
6. **Files are handed over as links**, not as mail.
7. **What chat does not do in a lab**:
   - accept terms or a licence, pass a bot check, type a password;
   - get around a demo mode, or start a trial again;
   - choose a value the task says the teacher must agree: it waits, or marks it "not decided";
   - write the student's name, group or signature, or say it is the student.
8. **Every lab comes with a note of what the AI did and what it decided**, for the student to give to the teacher. "Do it with me" is offered before "do it for me".
9. **Order of work.** Each step starts only when the one before has its number.
   1. The experiment of connectors ADR 0148: Archicad's API opens an IFC file and saves a `.pln`. Target: under 30 calls and one step by the person, against about 700 actions and six.
   2. The job with its list of questions, its waiting state and its check, in bot.
   3. The mailbox of connectors ADR 0147.
   4. Flisk Control through the bridge, only for steps the API cannot do.
   5. A Linux computer with a screen in fleet, only for a program that runs on Linux.

## Considered options

- **Build all of drawing 2 at once.** Rejected: three of its parts (Control for Linux, a screen in fleet, screen pictures) are costly, and the first experiment may show that none is needed.
- **Run the job inside chat's own request.** Rejected: 8 steps and one request against 787 actions and a day.
- **A new runner for long jobs.** Rejected: bot already keeps jobs in a database and wakes every five minutes.
- **Let the AI choose what the teacher did not answer**, as happened. Rejected: the task says those values are agreed with the teacher.

## Consequences

- A lab like this stays out of chat until step 2 exists. Today chat says so and offers what it can do: explain the task, plan it, make the model with code.
- The person's computer has to be on, with chat's page open, while the program is used.
- Whether a file made in a trial version opens in the teacher's education version is not checked. It is asked before the work starts.
- What the rules of Ukrainian universities say about work made with an AI has not been read in the original. It is read before step 2 ships.

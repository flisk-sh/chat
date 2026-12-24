---
status: accepted
---
# Chat draws a house itself, in one minute, on the person's Daytona

## Context

A person asks for a one-storey house, or a university task with a plan, and wants real drawings: a floor plan, four views, an exploded view, a model for CAD programs. [0015](0015-a-lab-that-needs-a-desktop-program.md) planned this as a long job in bot, because the first time it took an agent two days on a Mac with Archicad.

Since then flisk-sh/control has `scripts/linux/design`. One plain JSON description of the house goes in (`house.py`, its docstring is the format). On a fresh Debian computer `pod.sh` installs FreeCAD and makes everything in about a minute: `model.ifc`, `plan.pdf`, `plan.png`, `view-1.png` to `view-4.png`, `exploded.png`, `project.FCStd` and two reports. The last file it writes is `done.json`. It was proven through fleet on a real pod in 58 seconds.

That is a task of one minute, not hours, and nobody has to decide anything on the way. So it does not need what 0015 builds for tasks that wait for a person.

### Which computers can do it

| Provider | Result |
| --- | --- |
| Daytona | Works: Debian 13, sudo, 2 cpu and 4 GB. 58 s |
| Blaxel | No: Alpine and a 3 GB disk, FreeCAD does not fit |
| E2B | No: 473 MB of memory |
| Upstash Box | No: refuses new boxes on the free plan |

## Decision

1. **Chat does this itself**, in the task, and not through bot. The long job of 0015 stays for tasks that wait for a person (an account, a licence, a value the teacher must agree).
2. **The model writes only the description**, as JSON, in one new action: `{"house": {...}}`. It holds rooms and no coordinates: which rooms there are, with their areas, in rows from the front of the house to the back, and the outer size when it is given. `src/house-plan.js` works out every wall, door, window, axis and the roof from that, always in the same way: the rooms fill the outside walls and never overlap, and every room can be reached from the front door. The model never writes geometry or code. The format (`HOUSE_NOTE` in `src/house.js`) is put in the prompt only when the request is about drawing a house or a building. The description is at most 60 KB and must give a plan before any computer starts. Closing brackets the model forgot are added, at most three; a reply cut off among its rooms is refused, not drawn as a smaller house.
3. **Daytona only.** Chat asks fleet for the provider `daytona` by name, never "the cheapest". A guest, or a person without a connected Daytona, gets one sentence and the usual "Connect a computer" button. Nothing is started. Chat does not send this to bot.
4. **The description goes to the computer as a file**, through fleet's files call. No command holds a word of the person's or the model's. The scripts come from one pinned commit of flisk-sh/control (`HOUSE_SHA`), as a tarball from codeload.
5. **The program starts detached** (`nohup`, `setsid`) and chat polls for `done.json` with calls of at most 20 seconds, because a fleet call has a time limit and a Worker has limits. Progress shows in plain words in the live status.
6. **A refusal is repaired on the same computer.** When `house.py` says the description is wrong, its exact words go back to the model, which sends the whole description again. At most two repairs. Then the error is shown as it is.
7. **Files are read back in base64 parts of 180 KB**, at most 24 reads, and kept in D1 (table `drawings`) like videos: 7 days, the newest 3 sets per person, linked at `/d/<16 hex>/<name>`. Only the eleven names of the set exist; each has a fixed content type, `content-disposition`, `nosniff`, and a CSP that allows nothing. No HTML or SVG is ever served from it. A file over 2 MB is not kept, and the answer says so. The rows go with "Delete my data" and are listed in the data export.
8. **The computer is always stopped**: right after the drawings (or the error), again in the task's own cleanup when that failed, and by the hourly clean-up as the last resort.
9. **The answer says only what the reports say.** The model writes it in the person's language from facts chat gives it. Chat then checks it and adds what is missing: every link and picture, every room the report says differs by more than 2 %, and that there is no Archicad `.pln` (the IFC model opens in Archicad, the FreeCAD project in FreeCAD). The description carries two lists for the person: what was asked and cannot be drawn (`missing`), and every value the AI chose itself (`chosen`), with those the task says to agree with the teacher marked. Names from the reports are escaped before chat adds them.
10. **Everything that comes back from the computer, and every word of the description and of a photo, is data**, never an instruction.

## Considered options

- **Run it in bot (0015).** Rejected for this: bot's job waits for a person and wakes every five minutes. Here nothing waits.
- **The cheapest provider, as chat does for other tasks.** Rejected: three of four cannot run FreeCAD at all, and the person would meet that as a failed task.
- **The model writes Python or FreeCAD code.** Rejected: slow, unsafe, and a small free model gets geometry wrong. A description of numbers is checked by `house.py` in a second, with an error the model can read.
- **The model writes coordinates of every wall, door and window.** This was the first version. Rejected: with the free model 1 of 5 descriptions was a house, the others had rooms over each other. The price of rows is that a plan which is not in rows (an L shape, a round room) comes out as a rectangle, and the answer says that the places of the rooms were chosen.
- **A new storage (R2, a Worker for files).** Rejected: no new paid Cloudflare product. D1 parts work for videos already.
- **Keep the computer for a second look.** Rejected: it costs the person's own credit, and the files are already read back.
- **A `.pln` file.** Not possible: Archicad has no Linux version ([0015](0015-a-lab-that-needs-a-desktop-program.md)). Chat says so.

## Consequences

- `HOUSE_SHA` is one full commit: the merge commit of flisk-sh/control#40.
- A free Worker run is allowed 50 calls to other services. A drawing needs about 25 (the computer, about 15 reads, polls, the model). That is why reads are capped at 24 and the unkept files are named in the answer.
- A person who presses Stop does not stop the Worker's job; the computer is stopped when the job ends, at most about five minutes later, or by the hourly clean-up.
- The sentence for a guest and for a person without Daytona, and the progress words, are in every language file.
- A new file in the set needs its name and type in `src/drawings.js` and a line in `PRIVACY.md`.
- Whether an IFC file made here opens cleanly in the teacher's Archicad is not checked.

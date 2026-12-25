---
status: accepted
---
# Homework from photos: the free AI reads the pages, and one press says how to solve them

## Context

A person photographed six A4 pages of school tasks, and wanted the solutions written so they could be copied into a notebook. They did it in another chat, because Flisk Chat could not:

- The free AI never saw a picture. `vision` was `!chosen.free`, so a guest's photo was only a file for a computer.
- They had to write the same request by hand each time ("give me the solution of this lab work, with the calculations").
- One task had a table of measurements. The other chat left it empty, then filled it after a second request, and put a dash where a value had to be measured with a stopwatch. That dash was the part they trusted.

## Decision

1. **Homework is its own short path** (`src/homework.js`), not a turn of the tool loop. Photos in, written solution out. It never starts a computer, publishes nothing and searches nothing.
2. **It starts in two ways**: a press on one of three choices that appear above the box when a photo is attached, or words that ask for it ("solve", "лабораторна", "домашнє завдання") sent with a photo.
3. **Three choices.** Whatever is typed in the box goes along as an extra wish.
   - **Solve it for me** (also what the words start): each task, the steps with the formulas, then the answer.
   - **Show two ways**: the same, solved by two different methods.
   - **Solve it with me**: one task and one step at a time, waiting for the person.
4. **Tables and measurements** have their own rules: [0011](0011-lab-work-and-tables.md). The **language** of the answer: [0010](0010-homework-language.md).
5. **Plain text that can be copied by hand**: `v = s / t`, not LaTeX.
6. **The photos stay for the next question** ("now fill table 1"). The page keeps them in memory, shows that it does, and has a button to drop them. They are not stored on the server and are gone after a reload.
7. **The free AI reads photos with free vision models**, listed with every other order in [the register](0013-fallback-register.md): OpenRouter's first, then Gemma on our Workers AI, with a small daily cap of its own because the account's free allowance is shared. A person's own key uses their own model.

## Considered options

- **A fourth answer mode next to Quick answer, Ask me first and Take your time ([0002](0002-answer-modes-visible.md)).** Rejected: those say how much the person wants to be involved, for any task. These three mean something only when there are photos, so they show only then.
- **Put a ready sentence in the box.** Rejected: the person still has to press Send, and the sentence is ours, not theirs.
- **Read the text from each photo first (OCR), then ask the text model.** Rejected for now: it loses drawings, tables and formulas, and costs one call per page. It is measured against this path before it is tried again ([0014](0014-chat-reads-a-photo-through-the-shared-reader.md), connectors ADR 0146).
- **`flisk-wolf-vision` on inference.** Not now: it takes one picture per request and allows 10 a day per key, and chat has one key for everybody.
- **A PDF of the solution.** Rejected by the person who asked: they copy it by hand.

## Consequences

- **It is on for everybody since 2026-12-25** (`HOMEWORK = "1"`), after the task set passed the mark in [0012](0012-homework-quality-mark.md) with 137 of 141. "0" takes it back.
- One homework question uses one of the day's free answers, and is given back when no model answered.
- Photos of a free question go to OpenRouter's free models, as the words of a free question already do.
- A small free model makes mistakes in maths. The prompt asks it to check each result, and the page says answers can be wrong.
- A photo sent with other words ("what is this?") still takes the old path, where the free AI cannot see it.

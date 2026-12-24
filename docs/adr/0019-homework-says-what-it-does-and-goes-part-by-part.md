---
status: accepted
---
# Homework says what it is doing, goes part by part, and puts the printed conditions in the table

## Context

On 2026-12-24 a tester ([0017](0017-a-link-for-testers-of-homework.md)) sent a real lab work of a university: six pages, four series of measurements, eight steps of processing, two calculations and sixteen questions. The answer was right where it could be checked: both calculations, every question, and no invented measurement. The tester still would not have used it. What they said, and what the same pages sent to the live site showed:

1. **A minute of nothing.** The first word came after 67 s in our run and after 90 s to 2 minutes for the tester. After "trying again in 5 s" that line stayed for a whole minute, long after the 5 s, while the model was already working. "Thinking, step 1 of 1" said nothing either.
2. **A second press did nothing**, and nothing said why.
3. **English in the Ukrainian page**: "Edit and resend", "Send again", the title of the ⋯ menu, "is busy, switching to", "step 1 of 1". The menu showed Ctrl, Shift and C on a phone.
4. **Cells with — that were printed on the page.** Number of swings 10…15, the angles, the lengths "not less than 50 cm" and "25…30 cm".
5. **Four tables** where the lab asks for one.
6. **Six photos could be refused.** The page lets 3 MB of photos through ([0008](0008-photos-are-shrunk-in-the-page.md)), but the server took 2 MB of text, which is 1.5 MB of photos. Above that it answered "type a task". The tester's photos were small because a messenger had compressed them. The ten pages of the task set are 1 MB together, so no test saw it.

## Decision

1. **The page says what is happening, and it is true at that moment**: sending the photos; received, waiting for the AI; every model is busy, again in 5 s; asking again; the AI is reading and solving, first words in 1 to 2 minutes; writing the solution. A new event, `status`, carries these. "Reading and solving" is sent at the first sign of life from the model, not from a clock.
2. **The solution is written part by part.** It starts with a list of the parts, then each part comes under its own heading. The page counts the headings: "part 2 of 6". It is still one request.
3. **A press while an answer is on its way says why nothing starts** and how to stop it.
4. **A printed condition is a given value**, also when it is a range or a limit. It goes into its cell as printed: ≥ 50 cm, 10…15, 4…5°. This makes [0011](0011-lab-work-and-tables.md) more exact. Its rule about measurements stays: — and never a number.
5. **One table in the task is one table in the answer**, with a column that names the series.
6. **Each numbered step of a lab is gone through**, with its conditions. A theoretical value that follows from the printed limits is worked out and is called theoretical. A value that the student chooses is named as such.
7. **`/api/run` takes 7.5 MB**, which is the 5 MB of files that 0008 allows, in base64. A bigger one gets a sentence about the files.
8. **The words above exist in every language of the page**, and a phone menu has no keyboard keys.
9. **The task set gets a lab like this one**: two pages, our own text and numbers. It checks that the conditions are in the table, that there is one table, and that the time column is empty.

## Considered options

- **A separate request for every part.** Not now: every request sends all photos again and waits in the same queue, so six parts are six waits, and a guest has ten free answers a day. It is the next step if long labs still lose parts.
- **Show the thinking of the model.** Rejected: reading it costs the processor time that broke long answers ([0016](0016-one-question-waits-for-a-busy-free-model.md)), and it is in English.
- **A progress bar in percent.** Rejected: nobody knows how long the model thinks, so the number would be made up.
- **Fill the time column with an example.** Rejected again, as in 0011. The tester said that — is right there.
- **Put the tester's pages in the task set.** Rejected: photos of a person are never put in this repository (0017).

## Consequences

- The wait itself is not shorter. It depends on free models.
- "Part 2 of 6" depends on the model following the format. Without headings the page shows only "Writing the solution".
- The model does not learn from a tester. What it does better next time is in the prompt, and the task set shows whether it worked.
- 4 MB of base64 costs 3 to 4 ms of processor time (0008), more than the 2 MB before. If long answers break off again, look here first.
- `HOMEWORK` stays "0" until a kept result passes ([0012](0012-homework-quality-mark.md)). The set now costs a guest 8 free answers.

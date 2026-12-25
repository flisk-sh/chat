# Glossary

- **Guest**: a visitor with no GitHub sign-in. Gets a private id (`anon-` and 16 hex digits) on first use, never on a page load. See [ADR 0005](docs/adr/0005-no-stored-id-before-first-use.md).
- **First use**: the first request that needs an id: a task, the talk, a transcription, keeping a page, a connector call or a UI tool.
- **Run id**: the number of a row in `task_runs`. A Discord alert carries it instead of the task's words; the admin route turns it into the row.
- **Delete my data**: `POST /account/delete`; removes every row stored under a login (`PERSONAL_TABLES` in `src/forget.js`).
- **AI mark**: the XMP `trainedAlgorithmicMedia` metadata written into pictures and videos the AI made (`src/ai-mark.js`).
- **Homework question**: photos of school tasks sent to be solved. Its own path, with no computer and no tools (`src/homework.js`, [ADR 0007](docs/adr/0007-homework-from-photos.md)).
- **Way**: how a homework question is solved: `solve`, `two` or `together`.
- **Kept photos**: the photos of the last homework question, held in the page's memory so the next question can use them.
- **Task set**: the ten pages with known answers that homework must pass before people see it (`evals/homework`, [ADR 0012](docs/adr/0012-homework-quality-mark.md)).
- **Fallback order**: one thing tried after another when the first cannot do the work. Every one is in `docs/fallbacks.json` ([ADR 0013](docs/adr/0013-fallback-register.md)).
- **Reader**: what turns a photo or a PDF into text and tables: a PDF's own text, an OCR engine on the device, or a vision model ([ADR 0014](docs/adr/0014-chat-reads-a-photo-through-the-shared-reader.md)).
- **House drawings**: the files a task makes from a plain description of a one-storey house: floor plan, four views, exploded view, IFC model, FreeCAD project. The AI writes the description; a program on the person's Daytona computer draws; the files are links at `/d/<id>/<name>` for 7 days (`src/house.js`, `src/drawings.js`, [ADR 0021](docs/adr/0021-chat-draws-a-house-itself.md)).
- **Flisk Code**: the app for work that is too big for chat; it runs in a folder on the person's own computer (flisk-sh/code). Chat recommends it with one card (`src/flisk-code.js`, [ADR 0023](docs/adr/0023-chat-recommends-flisk-code-for-big-work.md)).
- **Handoff**: the plain text that goes along to Flisk Code: the goal, what else was said, the links, the files to attach again and chat's last answer, marked as information.

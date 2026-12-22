# Glossary

- **Guest**: a visitor with no GitHub sign-in. Gets a private id (`anon-` and 16 hex digits) on first use, never on a page load. See [ADR 0005](docs/adr/0005-no-stored-id-before-first-use.md).
- **First use**: the first request that needs an id: a task, the talk, a transcription, keeping a page, a connector call or a UI tool.
- **Run id**: the number of a row in `task_runs`. A Discord alert carries it instead of the task's words; the admin route turns it into the row.
- **Delete my data**: `POST /account/delete`; removes every row stored under a login (`PERSONAL_TABLES` in `src/forget.js`).
- **AI mark**: the XMP `trainedAlgorithmicMedia` metadata written into pictures and videos the AI made (`src/ai-mark.js`).

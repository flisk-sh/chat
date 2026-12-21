// Endowment: the first thing a visitor owns here is a chat with an answer, saved in this browser's history, with no sign-in.
// Call it after the list was really written. It sends the Flisk Analytics event "owned" once for each chat that has an answer
// now and had none in the list before (a first answer, or a copy of a chat). The event name only: no text, no chat id.
// Fails quietly: a blocked or not yet loaded a.js must never stop a task.
const answered = (c) => !!c?.msgs?.some((m) => m.role === 'assistant' || m.publishedPage);
export function markOwned(before, after, flisk = globalThis.window?.flisk) {
  const had = new Set(before.filter(answered).map((c) => c.id));
  const made = after.filter((c) => answered(c) && !had.has(c.id)).length;
  for (let i = 0; i < made; i++) {
    try { flisk?.('owned'); } catch { /* analytics is optional */ }
  }
  return made;
}

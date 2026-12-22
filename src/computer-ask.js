// A task that names a computer or a terminal ("on a computer, run a terminal command ...") is not a question for a web search.
// When every free model is busy, chat falls back to searching the web (loop.js). For these tasks the search answers with
// unrelated snippets and no hint that no computer was used, so the fallback is skipped and the visitor sees the "busy" message.
const NAMES_COMPUTER = /\b(?:on|using|with|in)\s+(?:a|an|my|the)\s+(?:computer|terminal|shell|linux|vm|pod|sandbox)\b|\b(?:terminal|shell|bash)\s+command\b|\brun\s+(?:a|the|this)\s+(?:command|script|program)\b/i;

export const namesComputer = (task) => NAMES_COMPUTER.test(String(task ?? '').slice(0, 500));

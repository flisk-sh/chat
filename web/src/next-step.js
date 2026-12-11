// Pure helpers for the composer's next-step suggestions: while the person types a question, offer the questions they
// asked before that it starts, so Tab (or a click) finishes a question they already asked. No React, no storage here.

const MAX_LEN = 200;

// The person's own questions from saved chats: newest chat first, first line only, each question once.
export function pastQuestions(chats) {
  const seen = new Set(), out = [];
  const newest = [...(chats || [])].sort((a, b) => (b.at || 0) - (a.at || 0));
  for (const c of newest) {
    for (const m of c.msgs || []) {
      if (!m || m.role !== 'user') continue;
      const t = String(m.content || '').split('\n')[0].trim().slice(0, MAX_LEN);
      const key = t.toLowerCase();
      if (t && !seen.has(key)) { seen.add(key); out.push(t); }
    }
  }
  return out;
}

// The past questions the typed text starts, most recent first. Nothing for an empty box, a slash command or a line break:
// those have their own menu.
export function completions(typed, questions, limit = 3) {
  const q = String(typed || '');
  if (!q.trim() || q.includes('\n') || q.startsWith('/')) return [];
  const low = q.toLowerCase();
  const out = [];
  for (const p of questions) {
    if (p.length > q.length && p.toLowerCase().startsWith(low)) {
      out.push(p);
      if (out.length === limit) break;
    }
  }
  return out;
}

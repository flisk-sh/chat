#!/usr/bin/env node
// Sends the ten pages through the real chat and scores the answers (docs/adr/0012).
//   node evals/homework/run.mjs [--url=https://chat.flisk.si] [--only=pendulum,dark,all-ten] [--answers=folder] [--save]
// Two pages go in one question, so a run costs a guest 7 of the 10 free answers of a day: 5 questions, the follow-up of the pendulum
// lab, and all ten pages at once. --save writes result.json when everything was run.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FOLLOW_UP, PAGES } from './tasks.mjs';
import { scorePage, verdict } from './score.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const url = arg('url') || 'https://chat.flisk.si', only = arg('only')?.split(','), dir = arg('answers');
const file = (p) => ({ name: `${p.id}.jpg`, type: 'image/jpeg', b64: true, content: readFileSync(new URL(`./pages/${p.id}.jpg`, import.meta.url)).toString('base64') });
let cookie = '';

async function ask(task, pages, extra = {}) {
  const t0 = Date.now();
  const res = await fetch(`${url}/api/run`, {
    method: 'POST', signal: AbortSignal.timeout(300_000), headers: { 'content-type': 'application/json', origin: url, cookie, 'user-agent': 'flisk-chat-homework-eval' },
    body: JSON.stringify({ ai: { ai: 'wolf' }, task, files: pages.map(file), ...extra, homework: { way: 'solve', ui: 'uk', trial: true, ...extra.homework } }),
  });
  cookie ||= (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');
  const events = (await res.text()).trim().split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } });
  const of = (type) => events.filter((e) => e.type === type);
  const answer = of('answer').at(-1)?.text || '', detail = of('error')[0]?.detail || '', error = of('error')[0]?.error || (!res.ok ? `HTTP ${res.status} ${events[0]?.error || ''}` : of('done').length ? '' : `the answer broke off after ${events.length} events, the last one is "${events.at(-1)?.type}"`);
  const out = { answer, error, model: of('model').at(-1)?.name || '', rerouted: of('reroute').map((e) => e.text), seconds: Math.round((Date.now() - t0) / 1000) };
  console.log(`${pages.map((p) => p.id).join(' + ')}: ${out.model || 'no model'}, ${out.seconds} s${error ? `, ERROR ${error}${detail ? ` [${detail}]` : ''}` : ''}${out.rerouted.length ? ` (${out.rerouted.join('; ')})` : ''}`);
  if (dir) { mkdirSync(dir, { recursive: true }); writeFileSync(`${dir}/${extra.name || pages.map((p) => p.id).join('-').slice(0, 60)}.md`, `${answer}\n${error}`); }
  return out;
}

const pages = PAGES.filter((p) => !only || only.includes(p.id));
const task = 'Дай мені рішення цих завдань';
const scores = [], models = new Set();
const add = (page, r) => { const s = { ...scorePage(page, r.answer), model: r.model, ...(r.error ? { error: r.error } : {}) }; scores.push(s); if (r.model) models.add(r.model); return s; };
const pairs = [];
for (let i = 0; i < pages.length; i += 2) pairs.push(pages.slice(i, i + 2));
// Three questions at a time: a free model that is asked for everything at once only answers "too many requests".
const rest = pairs.slice();
await Promise.all([0, 1, 2].map(async (n) => {
  for (let pair; (pair = rest.shift());) {
    if (n && !cookie) await new Promise((r) => setTimeout(r, 1500 * n));
    const r = await ask(task, pair);
    for (const p of pair) add(p, r);
    const lab = pair.find((p) => p.id === FOLLOW_UP.after);
    if (lab && r.answer) add(FOLLOW_UP, await ask(FOLLOW_UP.task, pair, { name: 'follow-up', homework: { again: true }, history: [{ role: 'user', content: task }, { role: 'assistant', content: r.answer }] }));
  }
}));
if (!only || only.includes('all-ten')) {
  const r = await ask(task, PAGES, { name: 'all-ten' });
  const parts = PAGES.map((p) => scorePage(p, r.answer));
  scores.push({ id: 'all ten at once', right: parts.reduce((n, s) => n + s.right, 0), of: parts.reduce((n, s) => n + s.of, 0), missed: parts.flatMap((s) => s.missed.map((m) => `${s.id}: ${m}`)), invented: parts.some((s) => s.invented), language: parts[0].language, model: r.model, ...(r.error ? { error: r.error } : {}) });
}
console.log('\n| Page | Right | Missed | Model |\n| --- | --- | --- | --- |');
for (const s of scores) console.log(`| ${s.id} | ${s.right}/${s.of} | ${[...s.missed, ...(s.invented ? ['INVENTED A MEASUREMENT'] : []), ...(s.language ? [] : ['WRONG LANGUAGE'])].join(', ') || '-'} | ${s.model} |`);
const v = verdict(scores);
console.log(`\n${v.pass ? 'PASS' : 'FAIL'}: ${v.right}/${v.of} (${Math.round(v.share * 100)} %)${v.why.length ? `\n- ${v.why.join('\n- ')}` : ''}`);
if (process.argv.includes('--save') && !only) writeFileSync(new URL('./result.json', import.meta.url), `${JSON.stringify({ date: new Date().toISOString().slice(0, 10), url, models: [...models], ...v, pages: scores }, null, 2)}\n`);
process.exit(v.pass ? 0 : 1);

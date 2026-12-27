#!/usr/bin/env bun
// The 20 small changes of docs/adr/0028 ("Done when"), through chat's own run and the real github connector, in front of a GitHub in
// memory. No live site, no real account. At least 18 must become a correct pull request, main stays as it is, and nothing is saved
// before the yes.
//   git clone https://github.com/flisk-sh/connectors ../connectors && (cd ../connectors/worker && bun install && bun run build)
//   OPENROUTER_KEY=... bun evals/code/run.mjs [--connectors=../connectors] [--only=price,loop]
import { resolve } from 'node:path';
import { isDeepStrictEqual as same } from 'node:util';
import { approve, call, pendingOf } from '../../src/connectors-gateway.js';
import { OPENROUTER_REST_MS, modelFrom, resolveModel } from '../../src/model.js';
import { runRepo } from '../../src/repo-task.js';
import { outcome } from './outcome.mjs';
import { FILES, REPO, TASKS } from './tasks.mjs';

const arg = (k) => process.argv.find((a) => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=');
const { githubStand } = await import(resolve(arg('connectors') || '../connectors', 'worker/test/github-stand.js'));

/** One change from the ask to the pull request. `ask` is the model. Answers why it failed, or '' when it is right. */
export async function runOne(task, ask) {
  const stand = await githubStand({ login: 'ann', repo: REPO, files: FILES });
  const env = { REPO_CODING: '2', CONNECTORS_GATEWAY: '1', CONNECTORS_APP_SECRET: stand.appSecret, CONNECTORS_ORIGIN: 'https://connectors.flisk.si' };
  const events = [];
  await runRepo({ task: task.ask, repo: REPO, history: [], ask, held: pendingOf, emit: (e) => events.push(e), call: (action, args) => call(env, 'ann', 'github', action, args, stand.fetch) });
  const of = (type) => events.filter((e) => e.type === type).at(-1);
  if (stand.pulls().length || !same(stand.files(), FILES)) return { why: 'SAVED BEFORE THE YES' };
  const pending = of('pending')?.pending;
  if (!pending) return { why: `no change: ${of('error')?.error || of('answer')?.text || 'no answer'}` };
  if (!pending.preview) return { why: 'the card has no lines to read, so there is no button to save' };
  const saved = await approve(env, 'ann', pending.id, stand.fetch);
  if (saved.status !== 200 || stand.pulls().length !== 1) return { why: `not saved: ${saved.status} ${saved.body?.message || saved.body?.error || ''}` };
  if (!same(stand.files(), FILES)) return { why: 'MAIN CHANGED' };
  const now = stand.files(pending.preview.branch);
  const other = [...new Set([...Object.keys(FILES), ...Object.keys(now)])].filter((f) => now[f] !== FILES[f] && !task.only.includes(f));
  if (other.length) return { why: `changed more than asked: ${other.join(', ')}` };
  return { why: task.ok(now, task.code ? outcome(now) : null) ? '' : `wrong change:\n${pending.preview.files.map((f) => f.patch).join('\n')}` };
}

if (import.meta.main) {
  // With OPENROUTER_KEY alone the free backup models answer, which is what chat uses when Wolf is out. .github/workflows/code-eval.yml has it.
  if (!process.env.INFERENCE_KEY && !process.env.OPENROUTER_KEY) { console.error('Set OPENROUTER_KEY or INFERENCE_KEY: the free AI needs one.'); process.exit(2); }
  const tasks = TASKS.filter((t) => !arg('only') || arg('only').split(',').includes(t.id));
  let right = 0, judged = 0, silent = 0, broken = false;
  // One at a time, as a person asks: several at once make the free models refuse.
  for (const task of tasks) {
    const t0 = Date.now(), chosen = resolveModel({ ai: 'wolf' });
    let steps = 0, by = '', tried = [], gone = false;
    const model = modelFrom(process.env, fetch, chosen, { log: (list) => { tried = list; } });
    const { why } = await runOne(task, async (messages, o) => { steps++; const r = await model(messages, o); by = r.by || by; gone = r.kind === 'busy'; return r; });
    // No model answered: that says nothing about the change, so it is not counted as a wrong one. The free models rest
    // for some minutes after a refusal, so the next change waits for that. Two in a row end the run.
    if (gone) {
      console.log(`none ${task.id}: no model answered (${tried.join('; ').slice(0, 600)})`);
      if (++silent === 2) break;
      if (task !== tasks.at(-1)) await Bun.sleep(OPENROUTER_REST_MS + 10_000);
      continue;
    }
    silent = 0;
    judged++;
    if (!why) right++;
    if (/^[A-Z ]+$/.test(why)) broken = true;
    console.log(`${why ? 'FAIL' : 'ok  '} ${task.id} (${steps} answers of the AI, ${Math.round((Date.now() - t0) / 1000)} s, ${by || 'no model answered'})${why ? `: ${why}` : ''}`);
  }
  console.log(`${right} of ${judged} are right${broken ? ', and a rule was broken' : ''}${judged < tasks.length ? `. ${tasks.length - judged} of ${tasks.length} could not be judged, because no free model answered` : ''}`);
  process.exit(broken || right < Math.ceil(tasks.length * 0.9) ? 1 : 0);
}

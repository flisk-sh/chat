// Drawings of a one-storey house (docs/adr/0021). The AI writes which rooms there are and how they stand in rows;
// src/house-plan.js works out the walls, doors and windows. A program of github.com/flisk-sh/control (scripts/linux/design)
// turns that into an IFC model, a floor plan, four views, an exploded view and a FreeCAD project on the person's own Daytona
// computer, in about a minute. Chat starts it, waits, reads the files back, keeps them as links (src/drawings.js) and stops
// the computer.
//
// Everything that comes back from the computer, the description and the names inside it are data. The description goes to the
// computer as a file; no command here holds a word of the person's or the model's.
import { planHouse } from './house-plan.js';
import { DRAWING_FILES, DRAWING_FILE_BYTES, DRAWING_ORDER, DRAWING_PART_CHARS } from './drawings.js';

// The commit of flisk-sh/control with scripts/linux/design: the merge commit of flisk-sh/control#40.
export const HOUSE_SHA = '2bc6d198eb76df25d9b7fc07a3bb8434d852a945';
export const HOUSE_TAR = `https://codeload.github.com/flisk-sh/control/tar.gz/${HOUSE_SHA}`;
export const HOUSE_PROVIDER = 'daytona'; // the only provider that has FreeCAD installed and drawn on in 58 s (docs/adr/0021)
export const MAX_HOUSE_BYTES = 60_000;
export const MAX_REPAIRS = 2;
export const MAX_READ_PARTS = 24; // reads from the computer in one task: the free plan allows 50 calls per run, shared with the model's own
const DIR = '~/house';
const MAX_NOTES = 12;

// The refusals. One sentence each; the page already shows "Connect a computer" under an error of kind computer.
export const HOUSE_GUEST = 'Drawings of a house are made on a computer you connect yourself. Sign in with GitHub and connect Daytona, then ask again.';
export const HOUSE_NO_DAYTONA = 'Drawings of a house are made on a Daytona computer. Connect Daytona (it has free credit), then ask again.';
export const houseRefusal = (computer, guest = false) => (guest ? HOUSE_GUEST : computer?.providers?.includes(HOUSE_PROVIDER) ? null : HOUSE_NO_DAYTONA);

// The format is given to the model only for a request about a building: the general prompt stays small.
const BUILDING = /(?:house|home\b|cottage|bungalow|building|villa|cabin|будин|дім\b|дому\b|домів|хат[аиу]|котедж|дом\b|здани|casa\b|maison|haus\b|wohnhaus|huis\b)/iu;
const DRAWING = /(?:floor ?plan|blueprint|draw|drawing|\bplan\b|\bifc\b|freecad|archicad|\bcad\b|elevation|facade|façade|layout|креслен|накреслі|намал|план|фасад|чертеж|начерти|нарису|проєкт|проект|plano|grundriss|plattegrond)/iu;
const TOOL = /\b(?:ifc|freecad|archicad)\b/i;
export function asksHouse(task, history = []) {
  const recent = [String(task ?? ''), ...(Array.isArray(history) ? history.filter((m) => m?.role === 'user').slice(-2).map((m) => (typeof m.content === 'string' ? m.content : '')) : [])];
  return recent.some((t) => {
    const s = t.slice(0, 2000);
    return (BUILDING.test(s) && DRAWING.test(s)) || (TOOL.test(s) && /\b(?:house|building|storey|story)\b|будин|поверх/i.test(s));
  });
}

export const HOUSE_NOTE = `

DRAWINGS OF A HOUSE. The person wants drawings of a one-storey house (or a university task with a plan). Send ONE action, {"house": {...}}, as JSON. Chat works out every wall, door and window from it and makes the real drawings on a computer: a floor plan (PDF, PNG), four views, an exploded view, the IFC model and a FreeCAD project. You only say which rooms there are and how they stand. Do not send coordinates or code, do not run anything and do not write files for this.
Fields (metres and square metres, plain numbers):
- "name": text.
- "rows": the rooms as rows, from the FRONT of the house to the BACK. Each row is a list of rooms from left to right: [[{"name": "Hall", "area": 8}, {"name": "Kitchen", "area": 14}], [{"name": "Bedroom", "area": 15}]]. Give EVERY room of the task, once. Rows should have about the same total area; a corridor that joins many rooms is a row of its own between them. Put a toilet or a storage room next to another small room.
- In a room: "name"; "area" ONLY when the task gives it (never invent one); "number" if the task numbers the rooms; "windows": how many, 0 for none, left out when the task does not say; "doors": names of the rooms it opens to, when the task says so. Every other door is placed for you.
- "entrance": the name of the room with the front door.
- "width" (left to right) and "depth" (front to back): the outer size, ONLY when the task gives it. Left out, it is worked out from the areas.
- "height" (ceiling), "outer_wall", "inner_wall" (thickness): only when the task gives them.
- "roof": {"pitch": degrees} for a roof with two slopes. Leave it out for a flat roof.
- "axes": true when the task asks for grid axes. "layers": [["Render", 10], ["Aerated concrete", 240]], material and millimetres of the outer wall from outside, only when the task gives them.
- "missing": short sentences, everything the task asks for that these fields cannot say (furniture, a terrace, a second storey, an L-shaped plan, another roof shape). [] if nothing.
- "chosen": what YOU decided because the task did not say it: [{"what": "roof slope", "value": "30 degrees", "agree": false}]. "agree": true for a value the task says to agree with the teacher.
Example: {"house": {"name": "Small house", "rows": [[{"name": "Kitchen", "area": 14}, {"name": "Hall", "area": 9}, {"name": "Bathroom", "area": 5}], [{"name": "Living room", "area": 22, "windows": 2}, {"name": "Bedroom", "area": 14}]], "entrance": "Hall", "roof": {"pitch": 30}, "missing": ["a terrace"], "chosen": [{"what": "roof slope", "value": "30 degrees", "agree": false}]}}
When the tool answers, write the answer in the language of the person: show the plan and the views as pictures, link every file, say what was asked and is not in the drawings and every room the tool says differs, list every value that was chosen and those to agree with the teacher, and say plainly that there is no Archicad .pln file: the IFC model opens in Archicad, and the FreeCAD project opens in FreeCAD. Say only what the tool's report says.`;

const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

// A description from the model: an object (or a JSON string of one). Returns { json, name, missing, chosen } or { error }.
export function cleanHouse(raw) {
  let d = raw;
  if (typeof d === 'string') {
    if (d.length > MAX_HOUSE_BYTES) return { error: `the description is over ${MAX_HOUSE_BYTES / 1000} KB: make it smaller` };
    try { d = JSON.parse(d); } catch { return { error: 'the description is not valid JSON: send {"house": {...}} with an object' }; }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { error: 'the description is one JSON object: {"house": {"rows": [[{"name": "Hall"}]]}}' };
  const plan = planHouse(d);
  if (plan.error) return { error: plan.error };
  const json = JSON.stringify(plan.description);
  if (new TextEncoder().encode(json).length > MAX_HOUSE_BYTES) return { error: `the description is over ${MAX_HOUSE_BYTES / 1000} KB: fewer or simpler items` };
  const list = (v) => (Array.isArray(v) ? v : []);
  return {
    json,
    name: plan.description.name,
    missing: [...list(d.missing).slice(0, MAX_NOTES), ...plan.missing.slice(0, MAX_NOTES)].map((m) => text(m, 240)).filter(Boolean),
    chosen: [...list(d.chosen).slice(0, 30), ...plan.chosen].filter((c) => c && typeof c === 'object').map((c) => ({ what: text(c.what, 80), value: text(c.value, 80), agree: c.agree === true })).filter((c) => c.what).slice(0, 40),
  };
}

const POLL = `cd ${DIR} && i=0; while [ ! -f out/done.json ] && [ $i -lt 5 ]; do sleep 3; i=$((i+1)); done; if [ -f out/done.json ]; then echo "done $(cat out/done.json)"; else echo running; ls out 2>/dev/null | tr '\\n' ' '; fi`;
const FETCH = `mkdir -p ${DIR} && cd ${DIR} && curl -fsSL --retry 2 ${HOUSE_TAR} | tar xz --wildcards '*/scripts/linux/*' && ls control-*/scripts/linux/design/pod.sh`;
const START = `cd ${DIR} && rm -rf out && (nohup setsid sh control-*/scripts/linux/design/pod.sh in.json out > run.log 2>&1 < /dev/null &) ; echo started`;
const ERRORS = `cd ${DIR}/out 2>/dev/null && { head -c 1500 house-report.json; echo; echo; echo '@@FLISK-SPLIT@@'; echo; tail -c 600 install.log 2>/dev/null; echo; echo '@@FLISK-SPLIT@@'; echo; head -c 1200 report.json 2>/dev/null; }`;
const LIST = `cd ${DIR}/out && for f in ${DRAWING_ORDER.join(' ')}; do [ -s "$f" ] && { base64 -w0 "$f" > "$f.b64" && split -b ${DRAWING_PART_CHARS} -d -a 2 "$f.b64" "$f.b64.p" && echo "$f $(wc -c < "$f") $(ls "$f".b64.p* | wc -l)"; }; done; echo; echo; echo '@@FLISK-SPLIT@@'; echo; head -c 8000 house-report.json; echo; echo; echo '@@FLISK-SPLIT@@'; echo; head -c 4000 report.json`;

const json = (s) => { try { return JSON.parse(s); } catch { return null; } };
const decode = (r) => {
  const c = String(r?.data?.content ?? '');
  if (r?.data?.encoding !== 'base64') return c.trim();
  try { return atob(c).trim(); } catch { return ''; }
};

// computer: fleet client (a run waits at most `seconds`). spec: from cleanHouse. repair(error, spec) -> a new spec or { error } (asks the model).
// save(files) -> { base } | { error }. Returns what the loop tells the model and what the answer must keep true.
export async function makeHouse({ computer, podId, spec, repair, save, emit = () => {}, maxPolls = 14, deadlineMs = 330_000 }) {
  const say = (t) => emit({ type: 'note', text: t });
  const t0 = Date.now();
  const late = () => Date.now() - t0 > deadlineMs;
  let current = spec;
  let repairs = 0;
  const put = async (s) => computer.write(podId, `${DIR}/in.json`, s.json);
  say('Checking the description of the house');
  const w = await put(current);
  if (w.error) return { error: `could not put the description on the computer: ${w.error}` };
  say('Getting the drawing program onto the computer');
  let f = await computer.run(podId, FETCH, { seconds: 40 });
  if (f.error || f.data?.exitCode) f = await computer.run(podId, FETCH, { seconds: 40 });
  if (f.error || f.data?.exitCode) return { error: `could not get the drawing program: ${f.error || String(f.data?.stderr || f.data?.stdout || '').slice(-300)}` };
  for (;;) {
    const s = await computer.run(podId, START, { seconds: 15 });
    if (s.error || s.data?.exitCode) return { error: `could not start the drawing program: ${s.error || String(s.data?.stderr || s.data?.stdout || '').slice(-300)}` };
    let done = null;
    let stage = repairs ? 'Drawing again with the fixed description' : 'Installing the drawing program (about a minute the first time)';
    say(stage);
    for (let i = 0; i < maxPolls && !done; i++) {
      if (late()) return { error: 'the drawings took too long (over 5 minutes)' };
      const r = await computer.run(podId, POLL, { seconds: 20 });
      if (r.error) return { error: r.error };
      const out = String(r.data?.stdout || '');
      const m = /^done (\{.*\})/m.exec(out);
      if (m) { done = json(m[1]) || { ok: false, step: 'unknown' }; break; }
      const next = /model\.ifc/.test(out) ? 'Model made: drawing the plan, four views and the exploded view' : 'Installing the drawing program (about a minute the first time)';
      if (next !== stage) { stage = next; say(next); }
    }
    if (!done) return { error: 'the drawings took too long' };
    if (done.ok === true) break;
    // Not ok: read why, from the files the program wrote.
    const e = await computer.run(podId, ERRORS, { seconds: 15 });
    const [houseOut = '', installLog = '', freecadOut = ''] = String(e.data?.stdout || '').split('@@FLISK-SPLIT@@');
    const reason = done.step === 'model' ? json(houseOut.trim())?.error || houseOut.trim().slice(0, 600) || 'the model was not made' : `${done.step || 'unknown'} step failed: ${(done.step === 'install' ? installLog : freecadOut).trim().slice(-500)}`;
    if (done.step !== 'model') return { error: `the drawing program stopped: ${reason}` };
    if (repairs >= MAX_REPAIRS) return { error: `the drawing program still refuses the description after ${repairs} fixes: ${reason}`, refused: reason };
    repairs++;
    say('The program found a mistake in the description: the AI fixes it');
    const fixed = await Promise.resolve(repair?.(reason, current)).catch((x) => ({ error: String(x?.message || x) }));
    if (!fixed || fixed.error) return { error: `the drawing program refused the description (${reason}) and it could not be fixed: ${fixed?.error || 'no answer'}`, refused: reason };
    current = fixed;
    const w2 = await put(current);
    if (w2.error) return { error: `could not put the fixed description on the computer: ${w2.error}` };
  }
  say('Reading the drawings back');
  const l = await computer.run(podId, LIST, { seconds: 40 });
  if (l.error || l.data?.exitCode) return { error: l.error || 'could not read the drawings back' };
  const [listing = '', houseText = '', reportText = ''] = String(l.data.stdout || '').split('@@FLISK-SPLIT@@');
  const found = listing.split('\n').map((x) => /^(\S+) (\d+) (\d+)$/.exec(x.trim())).filter(Boolean).map((m) => ({ name: m[1], size: Number(m[2]), n: Number(m[3]) })).filter((x) => Object.hasOwn(DRAWING_FILES, x.name));
  // What fits: the pictures and the plan first (the order of the list), within the number of reads and the size of one file.
  let budget = MAX_READ_PARTS;
  const take = [];
  const notStored = [];
  for (const x of DRAWING_ORDER.map((n) => found.find((y) => y.name === n)).filter(Boolean)) {
    if (x.size > DRAWING_FILE_BYTES || x.n > budget) notStored.push(x.name);
    else { budget -= x.n; take.push(x); }
  }
  const jobs = take.flatMap((x) => Array.from({ length: x.n }, (_, i) => ({ x, i })));
  const parts = new Map(take.map((x) => [x.name, []]));
  for (let i = 0; i < jobs.length; i += 4) {
    const batch = await Promise.all(jobs.slice(i, i + 4).map(async ({ x, i: p }) => ({ x, p, r: await computer.read(podId, `${DIR}/out/${x.name}.b64.p${String(p).padStart(2, '0')}`) })));
    for (const b of batch) {
      const chunk = b.r.error ? '' : decode(b.r);
      if (!/^[A-Za-z0-9+/=]+$/.test(chunk)) return { error: `could not read ${b.x.name} back${b.r.error ? `: ${b.r.error}` : ''}` };
      parts.get(b.x.name)[b.p] = chunk;
    }
  }
  say('Saving the drawings');
  const saved = await save(take.map((x) => ({ name: x.name, size: x.size, parts: parts.get(x.name) })));
  if (saved.error) return { error: saved.error };
  const house = json(houseText.trim()) || {};
  const report = json(reportText.trim()) || {};
  return {
    base: saved.base,
    files: take.map((x) => ({ name: x.name, url: `${saved.base}${x.name}`, size: x.size })),
    notStored,
    absent: DRAWING_ORDER.filter((n) => !found.some((y) => y.name === n)),
    made: house.made && typeof house.made === 'object' ? Object.entries(house.made).map(([k, v]) => `${v} ${k}`).join(', ') : null,
    area: house.area ?? null,
    asked: house.asked ?? null,
    differs: Array.isArray(house.differs) ? house.differs.map((d) => text(d, 300)).slice(0, 40) : [],
    reopened: report.ok === true,
    repairs,
    spec: current,
  };
}

// The facts the model writes the answer from. Names and notes come from the computer and from the description: data (the loop fences it).
export function houseFacts(r) {
  const lines = [
    `The drawings are ready. Show these pictures in the answer as markdown images, then link every file:`,
    ...r.files.map((f) => `${/\.png$/.test(f.name) ? '!' : ''}[${f.name}](${f.url}) (${f.size} bytes)`),
    `The links last 7 days.`,
    r.absent.length ? `NOT MADE (say so): ${r.absent.join(', ')}.` : 'Every file of the set was made.',
    r.notStored.length ? `NOT KEPT, too big for a link (say so): ${r.notStored.join(', ')}.` : '',
    `FreeCAD project opened again after saving: ${r.reopened ? 'yes' : 'NO, say that it was not checked'}.`,
    `The program's report, by IFC type: ${r.made || '?'}; rooms ${r.area ?? '?'} m2 in the model against ${r.asked ?? '?'} m2 written in the description.`,
    r.differs.length ? `ROOMS THAT DIFFER from the area in the description by more than 2 % (the "task" area is the number the AI wrote for that room: say which of them the person really gave and which the AI wrote; list each one):\n${r.differs.map((d) => `- ${d}`).join('\n')}` : 'No room differs from the task by more than 2 %.',
    r.repairs ? `The description was fixed ${r.repairs} time(s) after the program refused it.` : '',
    `There is no Archicad .pln file. The IFC model opens in Archicad; the FreeCAD project opens in FreeCAD. Say this.`,
    r.spec.missing.length ? `ASKED AND NOT IN THE DRAWINGS (list each one, as the AI said):\n${r.spec.missing.map((m) => `- ${m}`).join('\n')}` : `The AI named nothing the task asked that is missing: say that this is only what the AI judged, and that the person should check the plan against the task.`,
    r.spec.chosen.length ? `VALUES THE AI CHOSE ITSELF (list each one; those with agree=yes are "chosen by the AI, agree with your teacher"):\n${r.spec.chosen.map((c) => `- ${c.what}: ${c.value}${c.agree ? ' (agree=yes)' : ''}`).join('\n')}` : 'The AI listed no value it chose itself.',
  ].filter(Boolean);
  return lines.join('\n');
}

const safe = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[`*_[\]()|#]/g, (c) => `\\${c}`);

// The model writes the answer; what must not be lost is checked after it. A missing link, picture or room that differs is added
// at the end, in the words of the program; nothing is added that the reports do not say.
export function guardHouseAnswer(answer, r) {
  let out = String(answer ?? '');
  const lost = r.files.filter((f) => !out.includes(f.url));
  if (lost.length) out += `\n\n${lost.map((f) => `${/\.png$/.test(f.name) ? '!' : ''}[${f.name}](${f.url})`).join('\n')}`;
  const numbers = (d) => d.match(/\d+(?:[.,]\d+)?/g) || [];
  const unsaid = r.differs.filter((d) => !numbers(d).every((n) => out.includes(n)));
  if (unsaid.length) out += `\n\n${unsaid.map((d) => `- ${safe(d)}`).join('\n')}`;
  if (!/\.pln/i.test(out)) out += '\n\nNo Archicad .pln file was made: open the IFC model in Archicad, or the FreeCAD project in FreeCAD.';
  return out;
}

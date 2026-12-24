// Drawings of a one-storey house (docs/adr/0021). The AI writes a plain JSON description, never geometry. A program of
// github.com/flisk-sh/control (scripts/linux/design) turns it into an IFC model, a floor plan, four views, an exploded view and a
// FreeCAD project on the person's own Daytona computer, in about a minute. Chat starts it, waits, reads the files back, keeps them
// as links (src/drawings.js) and stops the computer.
//
// Everything that comes back from the computer, the description and the names inside it are data. The description goes to the
// computer as a file; no command here holds a word of the person's or the model's.
import { DRAWING_FILES, DRAWING_FILE_BYTES, DRAWING_ORDER, DRAWING_PART_CHARS } from './drawings.js';

// The commit of flisk-sh/control with scripts/linux/design (branch claude/control-build-house-from-text-7c4d92). Move it to the merge commit.
export const HOUSE_SHA = '23e970634cea00431b3bf63164e40b1bde161ea1';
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

DRAWINGS OF A HOUSE. The person wants drawings of a one-storey house (or a university task with a plan). Send ONE action: {"house": {...}} with the description below as JSON. Chat turns it into the real drawings on a computer: a floor plan (PDF, PNG), four views, an exploded view, the IFC model and a FreeCAD project. You write numbers only, never code or geometry. Do not run anything yourself and do not write files for this.
Sizes are metres; 0 is the finished floor; x goes right on the plan, y goes up; the plan starts at 0,0. Every box is [x0, y0, x1, y1] with x1 > x0 and y1 > y0.
Fields:
- "name": text. "height": ceiling height, 2.8 if left out.
- "walls": [{"id": "S", "kind": "external" | "bearing" | "partition", "box": [..]}]. Walls are thin boxes: external t = 0.4 thick, partitions 0.12. For a house W wide (x) and D deep (y) the four external walls are exactly: S [0, 0, W, t], N [0, D-t, W, D], W [0, t, t, D-t], E [W-t, t, W, D-t] (work out the numbers: N for 10 x 8 is [0, 7.6, 10, 8]). A wall on the short side under a two-slope roof gets "gable": true. A partition is a thin box from wall to wall: a vertical one [x, t, x+0.12, D-t], a horizontal one [t, y, W-t, y+0.12].
- "openings": [{"id": "D1", "wall": "<wall id>", "kind": "door" | "window", "at": where the opening STARTS, as a PLAN COORDINATE, never a distance from the wall's start (x for a wall that runs along x: south, north, horizontal partition; y for a wall that runs along y: west, east, vertical partition). On a vertical partition that runs from y 3.52 to 6.6, a door 0.8 wide has "at" between 3.52 and 5.8, for example 4.2; "at": 0.5 would be wrong, "width": 0.9, "height": 2.1, "sill": 0.9 (windows), "panes": 2}]. An opening must lie inside its wall and not overlap another.
- "rooms": [{"number": "1", "name": "Living room", "box": [..], "area": a number in m2, ONLY when the task gives that room's area (never invent one; leave the field out)}]. A room box is the clear space between the walls (it starts at a wall's inner face and ends at the next wall's inner face), rooms never overlap and never go outside the outer walls (you are told if they do), and together they fill the inside of the house. Give every room of the task. Partitions are the walls between them.
- "slabs": [{"name": "Floor", "box": [..], "top": 0, "thickness": 0.2}]. Cover the whole footprint.
- "roof": {"pitch": degrees 1 to 75, "ridge": height of the ridge above the floor, "box": [..]} the box covers the house with a small overhang. The ridge runs along the longer side. Leave "roof" out for a flat one.
- "axes" and "layers" are optional: LEAVE THEM OUT unless the task gives grid lines or wall layers. "axes": {"x": {"1": 0.2, "2": 7.8}, "y": {"A": 0.2, "B": 5.8}}. "layers": {"external": [["Render", 10], ["Insulation", 150], ["Aerated concrete", 240]]} (a list of [material, millimetres] PAIRS, from outside).
How to lay out the rooms so they never overlap: cut the inside into bands with a partition (a horizontal partition H across the whole inside at y = Y gives a south band from y = t to Y and a north band from Y + 0.12 to D - t); cut each band into rooms with vertical partitions. Rooms of one band have the same y0 and y1, the next room starts exactly where the last one ended (plus 0.12 for the partition between them), and the last room ends at the inner face of the east wall (W - t). Every room gets a door in a partition or an outer wall.
Check before you send: in every box x1 > x0 and y1 > y0; every opening lies inside its wall (at >= the wall's start and at + width <= its end, on the plan) and no two openings of a wall overlap; every "wall" an opening names exists; the JSON is complete (every bracket closed).
Two more fields are for the person, not for the drawing program:
- "missing": a list of short sentences: everything the task asks for that this format cannot draw (furniture, stairs, a terrace, a particular roof shape, dimension lines...). Be honest: if the roof is not what was asked, say so here. [] if nothing.
- "chosen": a list of every value YOU made up because the task did not give it: [{"what": "external wall thickness", "value": "0.4 m", "agree": false}]. Set "agree": true for a value the task says is agreed with the teacher.
Example (a 9 x 7 m house, four rooms: Hall and Kitchen in the south band, Living room and Bedroom in the north band): {"house": {"name": "Small house", "height": 2.8, "walls": [{"id": "S", "kind": "external", "box": [0, 0, 9, 0.4]}, {"id": "N", "kind": "external", "box": [0, 6.6, 9, 7]}, {"id": "W", "kind": "external", "box": [0, 0.4, 0.4, 6.6], "gable": true}, {"id": "E", "kind": "external", "box": [8.6, 0.4, 9, 6.6], "gable": true}, {"id": "H", "kind": "partition", "box": [0.4, 3.4, 8.6, 3.52]}, {"id": "V1", "kind": "partition", "box": [4.4, 0.4, 4.52, 3.4]}, {"id": "V2", "kind": "partition", "box": [5, 3.52, 5.12, 6.6]}], "openings": [{"id": "D1", "wall": "S", "kind": "door", "at": 1, "width": 0.9, "height": 2.1}, {"id": "W1", "wall": "S", "kind": "window", "at": 5.5, "width": 1.5, "height": 1.2, "sill": 0.9, "panes": 2}, {"id": "W2", "wall": "N", "kind": "window", "at": 1.5, "width": 1.6, "height": 1.4, "sill": 0.9, "panes": 2}, {"id": "W3", "wall": "N", "kind": "window", "at": 6, "width": 1.5, "height": 1.4, "sill": 0.9, "panes": 2}, {"id": "D2", "wall": "H", "kind": "door", "at": 1.5, "width": 0.8, "height": 2.05}, {"id": "D3", "wall": "V1", "kind": "door", "at": 1.5, "width": 0.8, "height": 2.05}, {"id": "D4", "wall": "V2", "kind": "door", "at": 4.2, "width": 0.8, "height": 2.05}], "rooms": [{"number": "1", "name": "Hall", "box": [0.4, 0.4, 4.4, 3.4]}, {"number": "2", "name": "Kitchen", "box": [4.52, 0.4, 8.6, 3.4]}, {"number": "3", "name": "Living room", "box": [0.4, 3.52, 5, 6.6]}, {"number": "4", "name": "Bedroom", "box": [5.12, 3.52, 8.6, 6.6]}], "slabs": [{"name": "Floor", "box": [0, 0, 9, 7], "top": 0, "thickness": 0.2}], "roof": {"pitch": 30, "ridge": 5, "box": [-0.5, -0.5, 9.5, 7.5]}, "missing": [], "chosen": [{"what": "ceiling height", "value": "2.8 m", "agree": false}]}}
When the tool answers, write the answer in the language of the person: show the plan and the views as pictures, link every file, say what was asked and is not in the drawings ("missing" and every room the tool says differs), list every value you chose yourself ("chosen") and those to agree with the teacher, and say plainly that there is no Archicad .pln file: the IFC model opens in Archicad, and the FreeCAD project opens in FreeCAD. Say only what the tool's report says.`;

const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

const num = (v) => typeof v === 'number' && Number.isFinite(v);
const boxOf = (b) => (Array.isArray(b) && b.length === 4 && b.every(num) ? b : null);
const label = (r, i) => `room ${i + 1} (${JSON.stringify(text(r?.name, 30))})`;
// What house.py does not look at and a free model often gets wrong: rooms that overlap, or lie outside the outer walls. Found here, before
// a computer starts, and given back to the model as it is. Rooms with an outline instead of a box are not checked.
export function planProblem(d) {
  // house.py answers a wrong shape here with a Python message nobody can act on ("too many values to unpack"): say what is meant.
  if (d.layers !== undefined && (!d.layers || typeof d.layers !== 'object' || Array.isArray(d.layers) || Object.values(d.layers).some((l) => !Array.isArray(l) || l.some((p) => !Array.isArray(p) || p.length !== 2 || typeof p[0] !== 'string' || !num(p[1]))))) return '"layers" is {"external": [["Render", 10], ["Insulation", 150]]}: for each kind of wall a list of [material, millimetres] pairs. Leave "layers" out if the task gives none';
  if (d.axes !== undefined && (!d.axes || typeof d.axes !== 'object' || Array.isArray(d.axes) || ['x', 'y'].some((k) => d.axes[k] !== undefined && (!d.axes[k] || typeof d.axes[k] !== 'object' || Array.isArray(d.axes[k]) || Object.values(d.axes[k]).some((v) => !num(v)))))) return '"axes" is {"x": {"1": 0.2, "2": 7.8}, "y": {"A": 0.2}}: names with numbers only. Leave "axes" out if the task gives none';
  const outer = (d.walls || []).filter((w) => w?.kind === 'external' && boxOf(w.box)).map((w) => w.box);
  const rooms = (d.rooms || []).map((r, i) => ({ r, i, b: boxOf(r?.box) })).filter((x) => x.b);
  if (outer.length >= 3) {
    const [x0, y0, x1, y1] = [Math.min(...outer.map((b) => b[0])), Math.min(...outer.map((b) => b[1])), Math.max(...outer.map((b) => b[2])), Math.max(...outer.map((b) => b[3]))];
    for (const { r, i, b } of rooms) if (b[0] < x0 - 0.01 || b[1] < y0 - 0.01 || b[2] > x1 + 0.01 || b[3] > y1 + 0.01) return `${label(r, i)} goes outside the outer walls, which cover x ${x0} to ${x1} and y ${y0} to ${y1}: keep every room box inside them`;
  }
  for (const a of rooms) for (const c of rooms) {
    if (a.i >= c.i) continue;
    const dx = Math.min(a.b[2], c.b[2]) - Math.max(a.b[0], c.b[0]);
    const dy = Math.min(a.b[3], c.b[3]) - Math.max(a.b[1], c.b[1]);
    if (dx > 0.15 && dy > 0.15) return `${label(a.r, a.i)} and ${label(c.r, c.i)} overlap by ${dx.toFixed(2)} x ${dy.toFixed(2)} m: rooms must not overlap, give each its own part of the floor`;
  }
  return '';
}

// A description from the model: an object (or a JSON string of one). Returns { json, name, missing, chosen } or { error }.
export function cleanHouse(raw) {
  let d = raw;
  if (typeof d === 'string') {
    if (d.length > MAX_HOUSE_BYTES) return { error: `the description is over ${MAX_HOUSE_BYTES / 1000} KB: make it smaller` };
    try { d = JSON.parse(d); } catch { return { error: 'the description is not valid JSON: send {"house": {...}} with an object' }; }
  }
  if (!d || typeof d !== 'object' || Array.isArray(d)) return { error: 'the description is one JSON object: {"house": {"walls": [...], "rooms": [...]}}' };
  const { missing, chosen, ...rest } = d;
  let json;
  try { json = JSON.stringify(rest); } catch { return { error: 'the description cannot be written as JSON' }; }
  if (new TextEncoder().encode(json).length > MAX_HOUSE_BYTES) return { error: `the description is over ${MAX_HOUSE_BYTES / 1000} KB: fewer or simpler items` };
  if (!Array.isArray(rest.walls) || !rest.walls.length) return { error: 'the description needs "walls" (a list with at least one wall)' };
  const plan = planProblem(rest);
  if (plan) return { error: plan };
  return {
    json,
    name: text(rest.name, 60) || 'House',
    missing: (Array.isArray(missing) ? missing : []).map((m) => text(m, 240)).filter(Boolean).slice(0, MAX_NOTES),
    chosen: (Array.isArray(chosen) ? chosen : []).filter((c) => c && typeof c === 'object').map((c) => ({ what: text(c.what, 80), value: text(c.value, 80), agree: c.agree === true })).filter((c) => c.what).slice(0, 40),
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
    made: house.made ?? null,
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
    `The program's report: ${r.made ?? '?'} items made, rooms ${r.area ?? '?'} m2 in the model against ${r.asked ?? '?'} m2 written in the description.`,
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

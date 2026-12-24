// The plan of a one-storey house, worked out in code. The AI only says which rooms there are, how big they are and which stand next
// to each other: rows of rooms, from the front to the back. Walls, partitions, doors, windows and the roof are computed here, so
// rooms cannot overlap and a door cannot miss its wall (docs/adr/0021). The result is the description house.py reads
// (flisk-sh/control scripts/linux/design). Metres; x goes right on the plan, y goes up, the front is y = 0.

const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const r3 = (v) => Math.round(v * 1000) / 1000;
const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const same = (s) => text(s, 60).toLowerCase();

export const MAX_ROOMS = 40;
const THIN = 1.2; // a room narrower than this is stacked with a neighbour, a row thinner than this joins the next one
const LEAST = 0.8; // no side of a room is shorter
const GAP = 0.1; // between an opening and a corner or another opening
const HALL = /hall|corridor|entr|lobby|passage|vestibul|foyer|хол|корид|перед|тамбур|вестиб|прихож|сін|flur|diele|gang|pasillo|couloir|entrée/i;
const WET = /bath|toilet|wc|shower|laundry|утил|ванн|туал|санвуз|с\/в|душ|пральн|bad\b|baño|salle d|storage|pantry|closet|boiler|комор|кладов|гардероб|котел|котёл|топочн/i;
const SLEEP = /bed|спальн|schlaf|dormitor|chambre|дитяч|детск/i;

// A number the AI sent, inside its limits; undefined when it sent none; an error message in `bad` when it is something else.
function reader(bad) {
  return (v, what, low, high) => {
    if (v === undefined || v === null || v === '') return undefined;
    const n = typeof v === 'string' ? Number(v.replace(',', '.').replace(/\s*(?:m2|m²|м2|м²|m|м)$/i, '')) : v;
    if (typeof n !== 'number' || !Number.isFinite(n) || n < low || n > high) { bad.push(`${what} must be a number from ${low} to ${high}`); return undefined; }
    return n;
  };
}

// Columns of one row. Small rooms are put behind each other in one column, so that a toilet does not become a slit.
function columnsOf(rooms, width, inner) {
  let cols = rooms.map((r) => [r]);
  const area = (c) => sum(c, (r) => r.area);
  const measure = () => {
    const free = width - (cols.length - 1) * inner;
    const depth = sum(cols, area) / free;
    return { depth, wide: cols.map((c) => (area(c) / sum(cols, area)) * free) };
  };
  for (;;) {
    const { depth, wide } = measure();
    const i = wide.findIndex((w) => w < THIN);
    if (i < 0 || cols.length < 2) return { cols, depth };
    const by = [i - 1, i + 1].filter((j) => j >= 0 && j < cols.length).sort((a, b) => area(cols[a]) - area(cols[b]));
    const j = by.find((k) => {
      const both = [...cols[i], ...cols[k]];
      return both.every((r) => (r.area / area(both)) * (depth - (both.length - 1) * inner) >= LEAST);
    });
    if (j === undefined) return { cols, depth };
    const [a, b] = [Math.min(i, j), Math.max(i, j)];
    cols = [...cols.slice(0, a), [...cols[a], ...cols[b]], ...cols.slice(b + 1)];
  }
}

// Divides a length in proportion, but gives no part less than LEAST while there is room: a toilet grows, the report names it.
function divide(length, weights) {
  const small = new Set();
  for (;;) {
    const left = length - small.size * LEAST;
    const total = weights.reduce((n, w, i) => n + (small.has(i) ? 0 : w), 0);
    const out = weights.map((w, i) => (small.has(i) ? LEAST : (w / total) * left));
    const next = out.findIndex((v, i) => !small.has(i) && v < LEAST);
    if (next < 0 || small.size + 1 >= weights.length) return out;
    small.add(next);
  }
}

// Free places along one wall. put() gives the start of an opening as near the wanted middle as it fits, or null.
class Side {
  constructor() { this.used = []; }
  put(from, to, width, middle = (from + to) / 2) {
    const starts = [middle - width / 2, from + GAP, to - GAP - width, ...this.used.flatMap(([a, b]) => [a - GAP - width, b + GAP])];
    const fits = starts.filter((s) => s >= from + GAP - 1e-6 && s + width <= to - GAP + 1e-6 && this.used.every(([a, b]) => s + width <= a - GAP + 1e-6 || s >= b + GAP - 1e-6));
    if (!fits.length) return null;
    const at = r3(fits.sort((a, b) => Math.abs(a + width / 2 - middle) - Math.abs(b + width / 2 - middle))[0]);
    this.used.push([at, at + width]);
    return at;
  }
}

/** { rows, ... } from the AI -> { description (for house.py), missing, chosen } or { error }. */
export function planHouse(d) {
  const bad = [];
  const read = reader(bad);
  const missing = [];
  const chosen = [];
  const chose = (what, value) => chosen.push({ what, value, agree: false });
  if (!Array.isArray(d.rows) || !d.rows.length) return { error: 'the description needs "rows": a list of rows, each a list of rooms, from the front of the house to the back' };
  let rows = d.rows.map((row) => (Array.isArray(row) ? row : Array.isArray(row?.rooms) ? row.rooms : [row]).filter((r) => r && typeof r === 'object')).filter((row) => row.length);
  let count = 0;
  rows = rows.map((row) => row.map((r) => {
    count++;
    const name = text(r.name, 60);
    if (!name) bad.push(`room ${count} needs a "name"`);
    return { number: text(r.number, 12) || String(count), name, asked: read(r.area, `the area of ${JSON.stringify(name)}`, 0.5, 1000), windows: read(r.windows, `"windows" of ${JSON.stringify(name)}`, 0, 12), doors: (Array.isArray(r.doors) ? r.doors : r.doors ? [r.doors] : []).map(same).filter(Boolean).slice(0, 12) };
  }));
  const rooms = rows.flat();
  if (!rooms.length) return { error: 'no row has a room in it' };
  if (rooms.length > MAX_ROOMS) return { error: `at most ${MAX_ROOMS} rooms` };
  const height = read(d.height, '"height"', 2, 6) ?? (chose('ceiling height', '2.8 m'), 2.8);
  // The layers of the outer wall say how thick it is.
  const layered = Array.isArray(d.layers) ? r3(sum(d.layers, (p) => (typeof p?.[1] === 'number' ? p[1] : 0)) / 1000) : 0;
  const outer = read(d.outer_wall, '"outer_wall"', 0.1, 1) ?? (layered >= 0.1 && layered <= 1 ? layered : undefined) ?? (chose('outer wall thickness', '0.4 m'), 0.4);
  const inner = read(d.inner_wall, '"inner_wall"', 0.05, 0.6) ?? (chose('partition thickness', '0.12 m'), 0.12);
  let width = read(d.width, '"width"', 3, 100);
  let depth = read(d.depth, '"depth"', 3, 100);
  const pitch = d.roof && typeof d.roof === 'object' ? read(d.roof.pitch, 'the roof "pitch"', 0, 60) : undefined;
  if (bad.length) return { error: bad.slice(0, 4).join('; ') };

  // Rooms without an area share what is left of a house whose size is given, or get a usual size.
  const inside = width && depth ? (width - 2 * outer - inner) * (depth - 2 * outer - (rows.length - 1) * inner) : null;
  const open = rooms.filter((r) => r.asked === undefined);
  const known = sum(rooms, (r) => r.asked ?? 0);
  const share = inside && open.length ? (inside - known) / open.length : null;
  if (share !== null && share < 1.5) return { error: `the rooms with an area already fill ${width} x ${depth} m: check the areas, or leave "width" and "depth" out if the task does not give them` };
  const usual = (r) => (HALL.test(r.name) ? 8 : WET.test(r.name) ? 5 : 14);
  const parts = sum(open, usual);
  for (const r of rooms) r.area = r.asked ?? (share === null ? usual(r) : (usual(r) / parts) * share * open.length);
  if (open.length) chose('areas the task does not give', open.map((r) => `${r.name} about ${r.area.toFixed(1)} m2`).join(', ').slice(0, 78));
  const total = sum(rooms, (r) => r.area);
  if (inside && Math.abs(total - inside) / inside > 0.2) return { error: `the rooms are ${total.toFixed(1)} m2 together, but a house of ${width} x ${depth} m has about ${inside.toFixed(1)} m2 inside: check the areas, or leave "width" and "depth" out if the task does not give them` };
  if (!width) {
    width = depth ? total / Math.max(1, depth - 2 * outer - (rows.length - 1) * inner) + 2 * outer + inner : Math.max(Math.sqrt(1.4 * total), 3) + 2 * outer;
    width = Math.ceil(width * 10) / 10;
    chose('width of the house', `${width} m`);
  }
  const wide = width - 2 * outer;

  // Rows that would be a slit join the smaller row next to them.
  for (;;) {
    const i = rows.length < 2 ? -1 : rows.findIndex((row) => columnsOf(row, wide, inner).depth < (row.length === 1 && HALL.test(row[0].name) ? 1 : THIN));
    if (i < 0) break;
    const j = [i - 1, i + 1].filter((k) => k >= 0 && k < rows.length).sort((a, b) => sum(rows[a], (r) => r.area) - sum(rows[b], (r) => r.area))[0];
    const [a, b] = [Math.min(i, j), Math.max(i, j)];
    rows = [...rows.slice(0, a), [...rows[a], ...rows[b]], ...rows.slice(b + 1)];
  }
  const laid = rows.map((row) => columnsOf(row, wide, inner));
  // A stack loses the partitions inside it, so the depth of a row follows from its rooms and those partitions.
  const need = laid.map(({ cols, depth: h }) => h + Math.max(...cols.map((c) => (c.length - 1) * inner)) / cols.length);
  const deep = depth ? depth - 2 * outer - (rows.length - 1) * inner : sum(need, (n) => n);
  if (!depth) {
    depth = r3(deep + 2 * outer + (rows.length - 1) * inner);
    chose('depth of the house', `${depth.toFixed(2)} m`);
  }
  const scale = deep / sum(need, (n) => n);

  const walls = [
    { id: 'S', kind: 'external', box: [0, 0, width, outer] },
    { id: 'N', kind: 'external', box: [0, depth - outer, width, depth] },
    { id: 'W', kind: 'external', box: [0, outer, outer, depth - outer] },
    { id: 'E', kind: 'external', box: [width - outer, outer, width, depth - outer] },
  ];
  const partition = (box) => walls.push({ id: `P${walls.length - 3}`, kind: 'partition', box });
  let y = outer;
  laid.forEach(({ cols }, i) => {
    const y1 = i === laid.length - 1 ? depth - outer : y + need[i] * scale;
    const tall = y1 - y;
    // The width a column needs for its rooms, then stretched so that the row ends at the east wall.
    const want = cols.map((c) => sum(c, (r) => r.area) / Math.max(0.1, tall - (c.length - 1) * inner));
    const widths = divide(wide - (cols.length - 1) * inner, want);
    let x = outer;
    cols.forEach((c, k) => {
      const x1 = k === cols.length - 1 ? width - outer : x + widths[k];
      let v = y;
      const depths = divide(tall - (c.length - 1) * inner, c.map((r) => r.area));
      c.forEach((r, n) => {
        const v1 = n === c.length - 1 ? y1 : v + depths[n];
        r.box = [x, v, x1, v1];
        if (n < c.length - 1) partition([x, v1, x1, v1 + inner]);
        v = v1 + inner;
      });
      if (k < cols.length - 1) partition([x1, y, x1 + inner, y1]);
      x = x1 + inner;
    });
    if (i < laid.length - 1) partition([outer, y1, width - outer, y1 + inner]);
    y = y1 + inner;
  });
  const slit = rooms.find((r) => Math.min(r.box[2] - r.box[0], r.box[3] - r.box[1]) < LEAST - 0.01);
  if (slit) return { error: `${JSON.stringify(slit.name)} would be ${Math.min(slit.box[2] - slit.box[0], slit.box[3] - slit.box[1]).toFixed(2)} m wide: put it in another row, next to other small rooms` };

  // Which rooms stand at which wall: { wall, from, to } of the part two rooms share, or of a room's own outer wall.
  const near = (a, b) => Math.abs(a - b) < 0.002;
  const touch = (r, w) => {
    const [a, b] = [r.box, w.box];
    const flat = w.box[2] - w.box[0] >= w.box[3] - w.box[1];
    const at = flat ? near(a[3], b[1]) || near(a[1], b[3]) : near(a[2], b[0]) || near(a[0], b[2]);
    const [from, to] = flat ? [Math.max(a[0], b[0]), Math.min(a[2], b[2])] : [Math.max(a[1], b[1]), Math.min(a[3], b[3])];
    return at && to - from > 0.3 ? { wall: w.id, from, to } : null;
  };
  const sides = Object.fromEntries(walls.map((w) => [w.id, new Side()]));
  const links = [];
  for (const w of walls.slice(4)) {
    const at = rooms.map((r) => ({ r, t: touch(r, w) })).filter((q) => q.t);
    for (const a of at) for (const b of at) {
      if (a.r === b.r || rooms.indexOf(a.r) > rooms.indexOf(b.r)) continue;
      const [from, to] = [Math.max(a.t.from, b.t.from), Math.min(a.t.to, b.t.to)];
      if (to - from >= 0.7 + 2 * GAP) links.push({ a: a.r, b: b.r, wall: w.id, from, to });
    }
  }
  const openings = [];
  const joined = new Map(rooms.map((r) => [r, new Set()]));
  const door = (l) => {
    if (joined.get(l.a).has(l.b)) return true;
    for (const size of WET.test(l.a.name + l.b.name) ? [0.8, 0.7] : [0.9, 0.8, 0.7]) {
      const at = sides[l.wall].put(l.from, l.to, size);
      if (at === null) continue;
      openings.push({ id: `D${openings.length + 1}`, wall: l.wall, kind: 'door', at, width: size, height: 2.1 });
      joined.get(l.a).add(l.b);
      joined.get(l.b).add(l.a);
      return true;
    }
    return false;
  };
  const outside = (r) => ['S', 'N', 'W', 'E'].map((id) => touch(r, walls.find((w) => w.id === id))).filter(Boolean);
  const OUT = /^(?:outside|outdoors|street|exterior|entrance|надвір|вулиц|зовні|улиц)/;
  const named = (n) => rooms.filter((r) => same(r.name) === n || r.number === n);
  const enter = (r) => {
    for (const side of outside(r)) {
      const at = sides[side.wall].put(side.from, side.to, 1);
      if (at === null) continue;
      openings.push({ id: `D${openings.length + 1}`, wall: side.wall, kind: 'door', at, width: 1, height: 2.1 });
      return true;
    }
    return false;
  };
  const wanted = [...named(same(d.entrance)), ...rooms.filter((r) => r.doors.some((n) => OUT.test(n)))];
  const ways = [...wanted, ...rooms.filter((r) => HALL.test(r.name)), ...rooms.filter((r) => !WET.test(r.name) && !SLEEP.test(r.name)), ...rooms];
  const start = ways.find(enter);
  if (!start) return { error: 'no room has an outer wall long enough for the entrance door' };
  if (wanted.length && !wanted.includes(start)) missing.push(`The entrance is in "${start.name}": "${wanted[0].name}" has no outer wall here`);
  for (const r of new Set(wanted)) if (r !== start) enter(r);
  for (const r of rooms) for (const n of r.doors) {
    if (OUT.test(n)) continue;
    const to = named(n);
    if (to.length && !to.some((q) => links.some((l) => ((l.a === r && l.b === q) || (l.a === q && l.b === r)) && door(l)))) missing.push(`No door between "${r.name}" and "${to[0].name}": they share no wall in this plan`);
  }
  // Every room gets a way in: from the hall if it can, through a bedroom or a bathroom only when there is no other.
  const reached = new Set();
  const visit = (r) => { if (reached.has(r)) return; reached.add(r); for (const n of joined.get(r)) visit(n); };
  visit(start);
  const cost = (r) => (HALL.test(r.name) ? 0 : WET.test(r.name) ? 3 : SLEEP.test(r.name) ? 2 : 1);
  for (;;) {
    const next = links.filter((l) => !l.shut && reached.has(l.a) !== reached.has(l.b)).sort((p, q) => cost(reached.has(p.a) ? p.a : p.b) - cost(reached.has(q.a) ? q.a : q.b))[0];
    if (!next) break;
    if (door(next)) visit(reached.has(next.a) ? next.b : next.a);
    else next.shut = true;
  }
  for (const r of rooms) if (!reached.has(r)) missing.push(`"${r.name}" has no door: no wall it shares has room for one`);

  for (const r of rooms) {
    const small = WET.test(r.name);
    let left = Math.round(r.windows ?? (HALL.test(r.name) ? 0 : 1));
    const asked = r.windows === undefined ? 0 : left;
    const free = outside(r).sort((a, b) => b.to - b.from - (a.to - a.from));
    free.forEach((side, i) => {
      const long = side.to - side.from;
      const n = Math.min(left, i === free.length - 1 ? left : Math.max(1, Math.floor(long / 1.6)));
      for (let k = 0; k < n; k++) {
        const most = Math.min(small ? 0.6 : 1.5, long / n - 2 * GAP);
        const at = most < 0.5 ? null : [most, 0.5].reduce((got, w) => got ?? ((p) => (p === null ? null : [p, w]))(sides[side.wall].put(side.from, side.to, r3(w), side.from + ((k + 0.5) * long) / n)), null);
        if (!at) continue;
        openings.push({ id: `W${openings.length + 1}`, wall: side.wall, kind: 'window', at: at[0], width: r3(at[1]), height: small ? 0.6 : 1.4, sill: small ? 1.5 : 0.9, panes: at[1] > 1 ? 2 : 1 });
        left--;
      }
    });
    if (asked && left) missing.push(`"${r.name}" has ${asked - left} of the ${asked} windows asked: its outer walls have no room for more`);
  }
  chose('places and sizes of doors and windows', 'doors 0.7 to 1 m, windows up to 1.5 x 1.4 m');
  chose('which room stands where', 'rows of rooms from the front to the back');

  const description = {
    name: text(d.name, 60) || 'House',
    height,
    walls: walls.map((w) => ({ ...w, box: w.box.map(r3) })),
    openings,
    rooms: rooms.map((r) => ({ number: r.number, name: r.name, box: r.box.map(r3), ...(r.asked === undefined ? {} : { area: r.asked }) })),
    slabs: [{ name: 'Floor', box: [0, 0, width, depth].map(r3), top: 0, thickness: 0.2 }],
  };
  if (pitch >= 1) {
    const over = 0.5;
    const alongX = width >= depth;
    const angle = (pitch * Math.PI) / 180;
    // The underside of the roof meets the top of the outer walls.
    const ridge = height + (Math.tan(angle) * Math.min(width, depth)) / 2 + 0.3 / Math.cos(angle);
    description.roof = { pitch, ridge: r3(ridge), box: [-over, -over, width + over, depth + over].map(r3) };
    for (const w of description.walls) if ((alongX ? ['W', 'E'] : ['S', 'N']).includes(w.id)) w.gable = true;
  } else missing.push('The roof: a flat roof, or one the task gives no slope for, is not drawn');
  if (d.axes === true) {
    const lines = (list) => [...new Set(list.map(r3))].sort((a, b) => a - b);
    const upright = description.walls.filter((w) => w.box[3] - w.box[1] > w.box[2] - w.box[0]);
    const level = description.walls.filter((w) => !upright.includes(w));
    // Only walls that cross the whole house get an axis, as on a real plan.
    const long = (w) => w.kind === 'external' || w.box[2] - w.box[0] > wide * 0.9;
    const xs = lines(upright.filter(long).map((w) => (w.box[0] + w.box[2]) / 2));
    const ys = lines(level.filter(long).map((w) => (w.box[1] + w.box[3]) / 2));
    description.axes = { x: Object.fromEntries(xs.map((v, i) => [String(i + 1), v])), y: Object.fromEntries(ys.map((v, i) => [String.fromCharCode(65 + i), v])) };
  }
  if (d.layers !== undefined && d.layers !== null) {
    const ok = Array.isArray(d.layers) && d.layers.every((p) => Array.isArray(p) && p.length === 2 && text(p[0], 60) && typeof p[1] === 'number' && p[1] > 0 && p[1] <= 2000);
    if (!ok) return { error: '"layers" is a list of [material, millimetres] pairs of the outer wall, from outside: [["Render", 10], ["Aerated concrete", 240]]. Leave it out if the task gives none' };
    if (d.layers.length) description.layers = { external: d.layers.map(([m, mm]) => [text(m, 60), mm]) };
  }
  return { description, missing, chosen };
}

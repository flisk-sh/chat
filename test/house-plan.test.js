import { describe, expect, test } from 'bun:test';
import { MAX_ROOMS, planHouse } from '../src/house-plan.js';

const long = (b) => b[2] - b[0] >= b[3] - b[1];
const size = (r) => (r.box[2] - r.box[0]) * (r.box[3] - r.box[1]);

// The rules of house.py (flisk-sh/control), and what it does not check: rooms do not overlap, every room can be reached.
function faults(d) {
  const out = [];
  const wall = new Map(d.walls.map((w) => [w.id, w]));
  for (const o of d.openings) {
    const b = wall.get(o.wall)?.box;
    const [from, to] = !b ? [1, 0] : long(b) ? [b[0], b[2]] : [b[1], b[3]];
    if (o.at < from - 1e-6 || o.at + o.width > to + 1e-6) out.push(`${o.id} leaves its wall`);
    for (const p of d.openings) if (p !== o && p.wall === o.wall && o.at < p.at + p.width && p.at < o.at + o.width) out.push(`${o.id} overlaps ${p.id}`);
  }
  const met = (a, b) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 0.002 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 0.002;
  const boxes = [...d.rooms.map((r) => [r.name, r.box]), ...d.walls.map((w) => [w.id, w.box])];
  boxes.forEach(([n, a], i) => boxes.slice(i + 1).forEach(([m, b]) => { if (met(a, b)) out.push(`${n} and ${m} overlap`); }));
  const rooms = new Set();
  const at = (o) => {
    const b = wall.get(o.wall).box;
    const m = o.at + o.width / 2;
    const points = long(b) ? [[m, b[1] - 0.05], [m, b[3] + 0.05]] : [[b[0] - 0.05, m], [b[2] + 0.05, m]];
    return points.map(([x, y]) => d.rooms.find((r) => x > r.box[0] && x < r.box[2] && y > r.box[1] && y < r.box[3]) || 'out');
  };
  const doors = d.openings.filter((o) => o.kind === 'door').map(at);
  rooms.add('out');
  for (let n = 0; n !== rooms.size;) { n = rooms.size; for (const [a, b] of doors) if (rooms.has(a) || rooms.has(b)) { rooms.add(a); rooms.add(b); } }
  for (const r of d.rooms) if (!rooms.has(r)) out.push(`${r.name} cannot be reached`);
  return out;
}

const TWELVE = {
  width: 18, depth: 9.9, height: 3, entrance: 'Lobby', roof: { pitch: 25 }, axes: true,
  rows: [
    [{ name: 'Lobby', area: 5 }, { name: 'Kitchen', area: 24 }, { name: 'Living room', area: 32, windows: 3 }],
    [{ name: 'Corridor', area: 21 }],
    [{ name: 'Bedroom 1', area: 17 }, { name: 'Bedroom 2', area: 15 }, { name: 'Bathroom', area: 6 }, { name: 'Toilet', area: 2.4 }, { name: 'Boiler room', area: 6 }, { name: 'Pantry', area: 3 }],
  ],
};

describe('the plan of a house', () => {
  test('a big house of a given size: right outer size, nothing overlaps, every room has a door', () => {
    const { description: d, missing } = planHouse(TWELVE);
    expect(faults(d)).toEqual([]);
    expect(d.walls.find((w) => w.id === 'N').box).toEqual([0, 9.5, 18, 9.9]);
    expect(d.rooms).toHaveLength(10);
    expect(d.openings.filter((o) => o.kind === 'window' && o.wall === 'S').length).toBeGreaterThanOrEqual(4);
    expect(d.axes.x).toEqual({ 1: 0.2, 2: 17.8 });
    expect(Object.keys(d.axes.y)).toEqual(['A', 'B', 'C', 'D']);
    expect(d.walls.filter((w) => w.gable).map((w) => w.id)).toEqual(['W', 'E']);
    expect(missing).toEqual([]);
  });

  test('with no size given the house is made to fit the areas', () => {
    const { description: d, chosen } = planHouse({ rows: [[{ name: 'Kitchen', area: 14 }, { name: 'Hall', area: 9 }, { name: 'Bathroom', area: 5 }], [{ name: 'Living room', area: 22 }, { name: 'Bedroom', area: 14 }]] });
    expect(faults(d)).toEqual([]);
    for (const r of d.rooms) expect(Math.abs(size(r) - r.area) / r.area).toBeLessThan(0.02);
    expect(chosen.map((c) => c.what)).toEqual(expect.arrayContaining(['width of the house', 'depth of the house', 'ceiling height']));
  });

  test('a room with no area is said to be chosen, and gets no area of the task', () => {
    const { description: d, chosen } = planHouse({ width: 10, depth: 8, rows: [[{ name: 'Hall' }, { name: 'Kitchen', area: 14 }], [{ name: 'Bedroom' }]] });
    expect(faults(d)).toEqual([]);
    expect(d.rooms.map((r) => r.area)).toEqual([undefined, 14, undefined]);
    expect(chosen.find((c) => c.what.startsWith('areas')).value).toContain('Hall');
  });

  test('doors go where the task says, and one that cannot is named', () => {
    const { description: d, missing } = planHouse({ entrance: 'Hall', rows: [[{ name: 'Hall', area: 10 }, { name: 'Kitchen', area: 12 }, { name: 'Study', area: 12, doors: ['Kitchen', 'Hall'] }]] });
    expect(faults(d)).toEqual([]);
    expect(missing.join()).toContain('No door between "Study" and "Hall"');
  });

  test('sizes that do not fit together are sent back in words the AI can act on', () => {
    expect(planHouse({ width: 20, depth: 20, rows: [[{ name: 'Hall', area: 10 }]] }).error).toContain('leave "width" and "depth" out');
    expect(planHouse({ rows: [[{ name: 'Hall', area: 'big' }]] }).error).toContain('area of "Hall"');
    expect(planHouse({ rows: [[{ area: 4 }]] }).error).toContain('needs a "name"');
    expect(planHouse({ rows: [Array.from({ length: MAX_ROOMS + 1 }, (_, i) => ({ name: `R${i}` }))] }).error).toContain('at most');
    expect(planHouse({ rows: [[{ name: 'Hall', area: 10 }]], layers: ['Render', 10] }).error).toContain('pairs');
  });

  test('the layers of the outer wall give its thickness', () => {
    const d = { rows: [[{ name: 'Hall', area: 8 }, { name: 'Room', area: 18 }]], layers: [['Render', 10], ['Insulation', 100], ['Aerated concrete', 300]] };
    const plan = planHouse(d);
    expect(plan.description.walls.find((w) => w.id === 'S').box[3]).toBe(0.41);
    expect(plan.chosen.some((c) => c.what === 'outer wall thickness')).toBe(false);
    expect(planHouse({ ...d, outer_wall: 0.5 }).description.walls.find((w) => w.id === 'S').box[3]).toBe(0.5);
  });

  test('500 houses made at random are all sound', () => {
    let seed = 11;
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const NAMES = [['Hall', 5, 14], ['Living room', 14, 30], ['Kitchen', 9, 20], ['Bedroom', 9, 20], ['Bathroom', 3.5, 8], ['WC', 1.5, 3], ['Storage', 2, 6]];
    let made = 0;
    for (let i = 0; i < 500; i++) {
      const rows = Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => Array.from({ length: 1 + Math.floor(rnd() * 5) }, () => {
        const [name, low, high] = NAMES[Math.floor(rnd() * NAMES.length)];
        return { name, ...(rnd() < 0.85 ? { area: Math.round((low + rnd() * (high - low)) * 10) / 10 } : {}), ...(rnd() < 0.3 ? { windows: Math.floor(rnd() * 4) } : {}) };
      }));
      const { description: d, missing } = planHouse({ rows, roof: { pitch: 30 } });
      if (!d) continue;
      made++;
      const said = missing.filter((m) => m.includes('has no door')).length;
      expect(faults(d).slice(said)).toEqual([]);
    }
    expect(made).toBeGreaterThan(485);
  });
});

// A stand-in for a fleet computer that "draws a house": it answers the commands src/house.js sends, by what they contain.
// outcomes: what each start of the drawing program ends with, in order. GOOD is a success, a string is the error house.py prints (step "model").
import { DRAWING_ORDER } from '../src/drawings.js';

export const GOOD = { ok: true };

export function fakePod({ outcomes = [GOOD], files = DRAWING_ORDER, bytes = (n) => `data of ${n}`, differs = [], noStop = false } = {}) {
  const log = { writes: [], commands: [], starts: 0, stops: 0, created: 0, order: null };
  let n = 0;
  let current = null;
  const out = (stdout) => ({ status: 200, data: { exitCode: 0, stdout, stderr: '' } });
  const computer = {
    providers: ['daytona'],
    start: async (order) => { log.created++; log.order = order; return { data: { id: 'pod1', provider: 'daytona' } }; },
    stop: async () => { log.stops++; return noStop ? { status: 500 } : { status: 200 }; },
    write: async (id, path, content) => { log.writes.push({ path, content }); return { data: {} }; },
    run: async (id, command) => {
      log.commands.push(command);
      if (command.includes('codeload.github.com')) return out('control-x/scripts/linux/design/pod.sh');
      if (command.includes('pod.sh in.json out')) { current = outcomes[Math.min(n++, outcomes.length - 1)]; log.starts++; return out('started'); }
      if (command.includes('out/done.json') && command.includes('sleep 3')) {
        const ok = current === GOOD;
        return out(`done ${JSON.stringify(ok ? { ok: true, step: 'drawings' } : { ok: false, step: 'model' })}`);
      }
      if (command.includes('install.log')) return out(`${JSON.stringify({ ok: false, error: String(current) })}\n@@FLISK-SPLIT@@\n\n@@FLISK-SPLIT@@\n`);
      if (command.includes('base64 -w0')) {
        const listing = files.map((f) => `${f} ${bytes(f).length} 1`).join('\n');
        return out(`${listing}\n\n@@FLISK-SPLIT@@\n${JSON.stringify({ ok: true, made: { IfcWall: 7, IfcDoor: 5 }, area: 60, asked: 61, differs })}\n@@FLISK-SPLIT@@\n${JSON.stringify({ ok: true, reopened: 30 })}`);
      }
      return { status: 200, data: { exitCode: 1, stdout: '', stderr: 'unknown command' } };
    },
    read: async (id, path) => {
      const m = /\/out\/(.+)\.b64\.p(\d\d)$/.exec(path);
      if (!m) return { error: `no such file ${path}` };
      return { data: { encoding: 'utf8', content: btoa(bytes(m[1])) } };
    },
  };
  return { computer, log };
}

export const HOUSE = {
  name: 'Test house',
  rows: [[{ name: 'Living room', area: 20 }, { name: 'Hall', area: 8 }], [{ name: 'Bedroom', area: 14 }]],
  roof: { pitch: 30 },
  missing: ['a terrace'],
  chosen: [{ what: 'wall thickness', value: '0.4 m', agree: true }],
};

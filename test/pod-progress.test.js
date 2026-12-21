// #347: while a computer starts, the new page shows the same start-up bar as /classic: about 40 s to 90%, then a slow creep.
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { POD_EXP, applyEv, newTurn, podProgress } from '../web/src/events.js';

test('the bar runs to 90% in the usual start time, counts the seconds left, and never reaches 100% on its own', () => {
  const t0 = 1_000_000;
  expect(podProgress(t0, t0)).toEqual({ pct: 0, text: '0% · about 40s left' });
  expect(podProgress(t0, t0 + 20_000)).toEqual({ pct: 45, text: '45% · about 20s left' });
  expect(podProgress(t0, t0 + POD_EXP * 1000).text).toBe('90% · taking longer than usual, still starting');
  expect(podProgress(t0, t0 + 600_000).pct).toBe(98);
  expect(podProgress(t0, t0 - 5000).pct).toBe(0);
});

test('pod_starting sets the start time and pod_started clears it, so the bar shows only while a computer starts', () => {
  const starting = applyEv(newTurn('x'), { type: 'pod_starting' });
  expect(starting.podStarted).toBeGreaterThan(0);
  expect(applyEv(starting, { type: 'pod_started', provider: 'fly' }).podStarted).toBe(0);
  const app = readFileSync(new URL('../web/src/App.jsx', import.meta.url), 'utf8');
  expect(app).toContain('{running && t.podStarted > 0 && <PodProgress startedAt={t.podStarted} />}');
  // Only the turn that is running shows it: a stream that ends before pod_started leaves no bar ticking on an old turn.
  expect(app).toContain('<Answer t={x.t} running={busy && i === runAt}');
});

// The motion beside the message box: one request after another runs from the box through the tile to a kind of work.
// It returns a function that stops everything. With reduced motion nothing runs and the first kind is lit.
const NS = 'http://www.w3.org/2000/svg';
const VENDOR = '/vendor/three-0.128.0/three.min.js';

let three = null;
// three.js (about 150 KB on the wire) comes after the page itself; until then, and without WebGL, a drawn bubble stands in its place.
const loadThree = () => (three ||= new Promise((ok, no) => {
  const add = () => document.head.append(Object.assign(document.createElement('script'), {src: VENDOR, onload: ok, onerror: () => { three = null; no(new Error('three.js')); }}));
  if (document.readyState === 'complete') add(); else addEventListener('load', add, {once: true});
}));

export function startStage(stage, colors) {
  const REDUCED = matchMedia('(prefers-reduced-motion: reduce)');
  const svg = stage.querySelector('.h-wires'), canvas = stage.querySelector('canvas'), rows = [...stage.querySelectorAll('.h-kind')], leds = rows.map((r) => r.querySelector('.h-led'));
  const box = stage.parentElement.querySelector('.astryx-chat-composer');
  let live = true, tile = null, run = 0;
  const path = (color) => { const p = document.createElementNS(NS, 'path'); if (color) { p.setAttribute('class', 'dash'); p.style.setProperty('--c', color); } svg.append(p); return p; };
  svg.replaceChildren();
  const line = path(), wires = colors.map(() => path());

  const draw = () => {
    // Taken out of the page (the first message was sent): the browser still reports that size change, before the stop below runs.
    if (!live || !stage.parentElement) return;
    // The tile stands at the height of the box, wherever the greeting above it ends.
    const top = stage.parentElement.getBoundingClientRect().top, own = box.getBoundingClientRect();
    stage.style.setProperty('--box', `${own.top - top + own.height / 2}px`);
    const o = svg.getBoundingClientRect();
    const at = (e) => { const r = e.getBoundingClientRect(); return {l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, x: r.left - o.left + r.width / 2, y: r.top - o.top + r.height / 2}; };
    const c = at(canvas), b = at(box), w = c.r - c.l, first = at(leds[0]);
    // Beside the tile (a wide page, in either reading direction) the wires go sideways; under it (a phone) they go down.
    const side = Math.abs(first.x - c.x) > w * 0.4 && first.t < c.b;
    const s = first.x > c.x ? 1 : -1;
    if (side) { const from = s > 0 ? b.r : b.l; line.setAttribute('d', `M${from} ${c.y}L${c.x - s * w * 0.3} ${c.y}`); }
    else line.setAttribute('d', `M${c.x} ${b.b}L${c.x} ${c.t + w * 0.16}`);
    leds.forEach((led, i) => {
      const e = at(led);
      if (side) { const x = c.x + s * w * 0.3, end = e.x - s * 16, m = (end - x) * 0.55; wires[i].setAttribute('d', `M${x} ${c.y}C${x + m} ${c.y} ${end - m} ${e.y} ${end} ${e.y}`); }
      else { const x = e.x - (getComputedStyle(stage).direction === 'rtl' ? -22 : 22), y = c.b - w * 0.14, q = x < e.x ? 10 : -10; wires[i].setAttribute('d', `M${c.x} ${y}C${c.x} ${y + 40} ${x} ${y} ${x} ${y + 54}L${x} ${e.y - 10}Q${x} ${e.y} ${x + q} ${e.y}`); }
    });
  };
  const sizes = new ResizeObserver(draw);
  sizes.observe(stage); sizes.observe(box);
  void document.fonts?.ready.then(() => { if (live) draw(); });

  const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });
  // A short bright dash that runs along a wire.
  const send = (wire, color, ms, on) => new Promise((done) => {
    const dash = path(color), n = wire.getTotalLength(), L = 34, t0 = performance.now();
    dash.setAttribute('d', wire.getAttribute('d'));
    dash.style.strokeDasharray = `0 ${n}`;
    const step = (now) => {
      const k = Math.min(1, Math.max(0, now - t0) / ms), e = k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2;
      if (k === 1 || !on()) { dash.remove(); done(); return; }
      dash.style.strokeDasharray = `${L} ${n + L}`; dash.style.strokeDashoffset = L - e * (n + L);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  const light = (i) => {
    rows.forEach((r, n) => r.classList.toggle('on', n === i));
    wires.forEach((w, n) => { w.setAttribute('class', n === i ? 'on' : ''); w.style.setProperty('--c', colors[n]); });
    if (i >= 0) svg.append(wires[i]);
  };
  // Nothing moves while the person cannot see it: another tab, or the page scrolled on.
  let inView = true;
  const view = new IntersectionObserver(([e]) => { inView = e.isIntersecting; });
  view.observe(canvas);
  const unseen = () => document.hidden || !inView;
  const loop = async () => {
    const me = ++run, on = () => live && me === run && !REDUCED.matches;
    if (REDUCED.matches) { light(0); return; }
    for (let i = 0; on(); i = (i + 1) % rows.length) {
      while (unseen() && on()) await wait(400);
      light(-1);
      await send(line, colors[i], 420, on); if (!on()) return;
      tile?.kick(colors[i]); await wait(170);
      await send(wires[i], colors[i], 620, on); if (!on()) return;
      light(i); await wait(1700);
    }
  };
  const motion = () => void loop();
  REDUCED.addEventListener('change', motion);
  draw(); void loop();
  loadThree().then(() => import('./tile.js')).then((m) => { if (!live) return; tile = m.tile(canvas, REDUCED); if (tile) canvas.classList.add('live'); }).catch(() => {});

  return () => { live = false; sizes.disconnect(); view.disconnect(); REDUCED.removeEventListener('change', motion); tile?.stop(); };
}

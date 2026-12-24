// Runs inside the page: which buttons of an open sheet cannot be read. A button "spills" when its words are higher than it is, and two
// buttons "overlap" when one lies over the other (docs/adr/0018). It is sent to the browser as text, so it uses nothing from outside.
export function overlaps() {
  const all = [...document.querySelectorAll('dialog[open] .astryx-dropdown-menu button, dialog[open] .astryx-dropdown-menu [role=menuitem]')].filter((e) => e.getBoundingClientRect().height);
  const out = all.filter((e) => e.scrollHeight > e.clientHeight + 2).map((e) => 'spills: ' + e.textContent);
  all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
    if (a.contains(b) || b.contains(a)) return;
    const p = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 1 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 1) out.push('overlap: ' + a.textContent + ' / ' + b.textContent);
  }));
  return {count: all.length, out};
}

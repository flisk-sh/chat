// The chat as a window inside another Flisk site (/embed).
// A link in the window must not load inside it: the sites that frame the chat allow this page only, and GitHub's sign-in refuses to be framed.

/** True when a pressed link would replace the page in the window, so it has to open in a tab of its own. */
export function leavesWindow(a, here) {
  if (!a || a.hasAttribute('download') || (a.target && a.target !== '_self')) return false;
  let to;
  try { to = new URL(a.href, here); } catch (e) { return false; }
  if (!/^https?:$/.test(to.protocol)) return false;
  const now = new URL(here);
  return to.origin + to.pathname + to.search !== now.origin + now.pathname + now.search;
}

const isSignedIn = () => fetch('/settings/data').then((r) => r.json()).then((d) => d.named === true, () => false);

/**
 * Links open in a new tab. When the person is back and has signed in there, `onSignedIn` runs, once. Coming back halfway through does
 * not count, so the window goes on waiting.
 */
export function keepInWindow(onSignedIn, { doc = document, loc = location, signedIn = isSignedIn } = {}) {
  let isWaiting = false;
  const press = (e) => {
    const a = e.target?.closest?.('a[href]');
    if (!a) return;
    const to = new URL(a.href, loc.href);
    if (to.origin === loc.origin && to.pathname === '/auth/start') isWaiting = true;
    if (!leavesWindow(a, loc.href)) return;
    a.target = '_blank';
    a.rel = 'noopener';
  };
  const back = async () => {
    if (doc.visibilityState !== 'visible' || !isWaiting || !(await signedIn()) || !isWaiting) return;
    isWaiting = false;
    onSignedIn();
  };
  doc.addEventListener('click', press, true);
  doc.addEventListener('visibilitychange', back);
  return () => { doc.removeEventListener('click', press, true); doc.removeEventListener('visibilitychange', back); };
}

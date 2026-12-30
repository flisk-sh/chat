// Keep the message box ready to type. One focus on mount was not enough: the editor can mount after the effect runs,
// the shared bar or a late render can take focus, and a tab opened in the background never gets it.
const EDITOR = '.astryx-chat-composer-input [contenteditable], .astryx-chat-composer-input textarea';

export const editor = (doc = document) => doc.querySelector(EDITOR);

export const typing = (el) => !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

// The element that really has focus. Inside a shadow root the document only names the host (the shared bar's search).
const focused = (a) => { while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

// Something with the focus went away (a dialog, a panel, a pressed button), and what opened it may be gone too. The focus then falls to
// the page, or to a wrapper around it all, and a keyboard starts from the top. Give it to `find()`, or else to the message box; on a
// touch screen to the + button, where no keyboard pops up. Focus that is anywhere else stays. `tries`: what takes it is drawn later.
export function focusIfLost(find, tries = 1) {
  setTimeout(() => {
    const at = document.activeElement, box = editor();
    const lost = !at || at === document.body || (at !== box && !!box && at.contains(box));
    const to = lost && (find ? find() : matchMedia('(pointer: coarse)').matches ? document.querySelector('.astryx-chat-composer button[aria-haspopup]') : box);
    if (to) to.focus({preventScroll: true});
    else if (tries > 1) focusIfLost(find, tries - 1);
  }, tries > 1 ? 50 : 0);
}

// A key that would insert text, with no shortcut modifier held. A browser that fills in a saved value sends a key event without a `key`.
export const printable = (e) => e.key?.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey;

export function keepComposerFocused(handle, {touch = false, win = window} = {}) {
  const doc = win.document;
  const layer = (a) => !!a?.closest?.('dialog,[role=dialog],[role=menu],[role=listbox]');
  // closest() stops at a shadow root, so look on both sides of it.
  const busyAt = (a) => typing(focused(a)) || layer(a) || layer(focused(a));
  let acted = false; // true once the visitor has pressed a key or the pointer: from then on, where they are is their choice
  const onAct = () => { acted = true; };
  let landed = false; // true once the box has had the focus
  const grab = () => {
    if (touch) return;
    const el = editor(doc);
    const a = doc.activeElement;
    // Typing elsewhere, inside an open menu or dialog, or on a control they moved to: leave them there.
    if (a !== el && (busyAt(a) || (acted && a && a !== doc.body))) return;
    if (handle()?.focus) handle().focus(); else if (el) el.focus();
    if (doc.activeElement !== el && el) el.focus();
    if (el && doc.activeElement === el) landed = true;
  };
  // A visitor who is at work already may be between two controls just now (a chat row that is drawn anew): do not take that focus.
  const settle = () => { if (!acted || !landed) grab(); };
  const timers = [0, 50, 150, 400, 1000, 2500].map((ms) => win.setTimeout(settle, ms));
  const onKey = (e) => {
    onAct();
    if (touch || !printable(e) || e.defaultPrevented) return;
    const a = doc.activeElement;
    if (busyAt(a)) return;
    if (e.key === ' ' && a && a !== doc.body) return; // Space presses the focused control
    const el = editor(doc);
    if (el) el.focus(); // the key then types into the box
  };
  win.addEventListener('focus', grab);
  win.addEventListener('pageshow', grab);
  doc.addEventListener('visibilitychange', grab);
  doc.addEventListener('keydown', onKey, true);
  doc.addEventListener('pointerdown', onAct, true);
  return () => {
    doc.removeEventListener('pointerdown', onAct, true);
    timers.forEach((t) => win.clearTimeout(t));
    win.removeEventListener('focus', grab);
    win.removeEventListener('pageshow', grab);
    doc.removeEventListener('visibilitychange', grab);
    doc.removeEventListener('keydown', onKey, true);
  };
}

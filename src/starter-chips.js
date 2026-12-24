// Not a page but a written answer (LAB in src/starters.js). `translate`: the prompt is sent in the page's language, so the answer is in it too.
// Guests see it last of the four examples; a signed-in person sees it fourth, among the kinds of work.
export const LAB_CHIP = { label: 'A lab report', prompt: 'Do a lab report: find g with a pendulum', translate: true };

// The label and prompt of each example chip. Apart from their ready pages (src/starters.js), so the app's bundle, which
// shows only the chips, does not carry three whole pages.
export const CHIPS = [
  { label: 'A coffee shop website', prompt: 'A one-page website for my coffee shop' },
  { label: 'A wedding invite page', prompt: 'A wedding page with the date, the place and an RSVP form' },
  { label: 'A bakery menu page', prompt: 'A menu page for my bakery with prices and opening hours' },
  LAB_CHIP,
];

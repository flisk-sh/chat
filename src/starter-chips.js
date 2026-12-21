// The example chips on the empty chat: what the button says and what it sends. Both chat pages (src/page.js and
// web/src/App.jsx) show these. The ready page each one makes is in src/starters.js, which only the Worker loads: the
// pages stay out of the browser bundle, which has a size budget (test/app-page.test.js).
export const STARTER_CHIPS = [
  { label: 'A coffee shop website', prompt: 'A one-page website for my coffee shop' },
  { label: 'A wedding invite page', prompt: 'A wedding page with the date, the place and an RSVP form' },
  { label: 'A bakery menu page', prompt: 'A menu page for my bakery with prices and opening hours' },
];

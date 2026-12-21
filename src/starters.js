// The example chips on the empty chat ("A coffee shop website", ...). They are the first thing a new visitor tries, so each
// one must end in a live page on the first try. A free model that is busy, or that asks "what kind of page?" (2026-12-21:
// nine reroutes, then a question and no link), loses that visitor. So an example sent as it is gets a ready page that fits
// it: no model call, no question, the right photo and button. The visitor then changes it in plain words, like any page.
// Both chat pages (src/page.js and web/src/App.jsx) read their chips from here, so a chip and its page never drift apart.

export const STARTERS = [
  {
    label: 'A coffee shop website',
    prompt: 'A one-page website for my coffee shop',
    site: {
      layout: 'menu',
      look: 'cinematic',
      accent: 'forest',
      photo: 'A barista pouring latte art into a ceramic cup on the wooden counter of a cosy coffee shop, an espresso machine and a tray of croissants behind',
      title: 'Bean There',
      tagline: 'Fresh coffee, warm pastries and a good seat by the window.',
      about: 'A small neighbourhood coffee shop. We roast our beans every week and bake every morning, so come in, sit down and stay as long as you like.',
      button: 'Visit us',
      currency: '€',
      sections: [
        { name: 'Coffee', items: [
          { name: 'Espresso', price: '€2.00', text: 'A double shot of our house blend.' },
          { name: 'Cappuccino', price: '€3.20', text: 'Espresso with steamed milk and a thick foam.' },
          { name: 'Flat white', price: '€3.50', text: 'A double shot with silky milk.' },
          { name: 'Iced latte', price: '€3.80', text: 'Over ice, with any milk you like.' },
        ] },
        { name: 'Tea and more', items: [
          { name: 'Chai latte', price: '€3.40', text: 'Spiced black tea with steamed milk.' },
          { name: 'Hot chocolate', price: '€3.20', text: 'Dark chocolate, whipped cream on request.' },
        ] },
        { name: 'From the oven', items: [
          { name: 'Butter croissant', price: '€2.40', text: 'Baked here every morning.' },
          { name: 'Cinnamon bun', price: '€2.80', text: 'Soft, sticky and still warm.' },
          { name: 'Banana bread', price: '€2.60', text: 'A thick slice, toasted if you like.' },
        ] },
      ],
      hours: ['Mon-Fri 7:30-18:00', 'Sat-Sun 8:30-16:00'],
    },
    say: 'Here is your coffee shop website: {link}\n\nIt has a menu with prices, opening hours and a place for your address. Tell me your shop name, your drinks and prices, or your hours, and I will change it.',
  },
  {
    label: 'A wedding invite page',
    prompt: 'A wedding page with the date, the place and an RSVP form',
    site: {
      layout: 'event',
      look: 'cinematic',
      accent: 'forest',
      photo: 'An outdoor wedding ceremony set up in a garden at golden hour, white chairs in rows, an arch of white flowers and soft string lights',
      title: 'Anna and Luka are getting married',
      tagline: 'We would love you to celebrate with us.',
      about: 'Join us for the ceremony in the garden, dinner under the lights and dancing until late. Please let us know by 1 May if you can come.',
      button: 'RSVP',
      when: 'Saturday 12 June 2027 · 15:00',
      where: 'The Garden House by the lake',
      schedule: [
        { time: '15:00', title: 'Ceremony', text: 'In the garden by the lake.' },
        { time: '16:30', title: 'Drinks and photos', text: 'On the terrace.' },
        { time: '18:30', title: 'Dinner', text: 'Long tables under the lights.' },
        { time: '21:00', title: 'Dancing', text: 'Until late.' },
      ],
    },
    say: 'Here is your wedding page: {link}\n\nIt has the date, the place, the plan for the day and an RSVP button. Tell me your names, the date and the venue, and I will put them in.',
  },
  {
    label: 'A bakery menu page',
    prompt: 'A menu page for my bakery with prices and opening hours',
    site: {
      layout: 'menu',
      look: 'cinematic',
      accent: 'forest',
      photo: 'Fresh sourdough loaves, croissants and fruit tarts on the wooden shelves and counter of a small artisan bakery in warm morning light',
      title: 'Golden Crust Bakery',
      tagline: 'Bread, pastries and cakes, baked fresh every morning.',
      about: 'We start baking at four so the shelves are full when you come in. Everything is made by hand in our own kitchen.',
      button: 'Visit us',
      currency: '€',
      sections: [
        { name: 'Bread', items: [
          { name: 'Sourdough loaf', price: '€4.50', text: 'Slow-proved for 24 hours.' },
          { name: 'Seeded rye', price: '€4.00', text: 'Dark, dense and full of seeds.' },
          { name: 'Baguette', price: '€1.80', text: 'Crisp crust, soft inside.' },
        ] },
        { name: 'Pastries', items: [
          { name: 'Butter croissant', price: '€1.90', text: 'Flaky, all butter.' },
          { name: 'Pain au chocolat', price: '€2.20', text: 'Two bars of dark chocolate.' },
          { name: 'Cinnamon roll', price: '€2.50', text: 'With a vanilla glaze.' },
        ] },
        { name: 'Cakes', items: [
          { name: 'Apple tart, slice', price: '€3.20', text: 'With almond cream.' },
          { name: 'Chocolate cake, slice', price: '€3.50', text: 'Rich and dark.' },
          { name: 'Whole cake to order', price: '€28.00', text: 'Ask us two days ahead.' },
        ] },
      ],
      hours: ['Mon-Fri 6:30-18:00', 'Sat 7:00-14:00', 'Sun closed'],
    },
    say: 'Here is your bakery menu page: {link}\n\nIt has your bread, pastries and cakes with prices, and your opening hours. Tell me your bakery name, what you bake, your prices or your hours, and I will change it.',
  },
];

const norm = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[\s.!]+$/u, '').replace(/\s+/g, ' ').trim();

// The example this message is, or null. Only an example sent as it is, as the first message of a chat: anything the visitor
// added ("... called Moon Roast") or a later turn is theirs, and goes to the model as usual.
export function starterFor(task, history = []) {
  const earlier = (Array.isArray(history) ? history : []).filter((m) => m?.role === 'user' && norm(m.content) !== norm(task));
  if (earlier.length || (Array.isArray(history) && history.some((m) => m?.role === 'assistant'))) return null;
  const t = norm(task);
  return STARTERS.find((s) => norm(s.prompt) === t) || null;
}

// The answer under the page: the link first, then what the visitor can ask next.
export const starterAnswer = (starter, url) => starter.say.replace('{link}', url);

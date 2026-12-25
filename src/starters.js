// The example chips on the empty chat ("A coffee shop website", ...). They are the first thing a new visitor tries, so each
// one must end in a live page on the first try. A free model that is busy, or that asks "what kind of page?" (2026-12-21:
// nine reroutes, then a question and no link), loses that visitor. So an example sent as it is gets a ready page that fits
// it: no model call, no question, the right photo and button. The visitor then changes it in plain words, like any page.
// Its photo is a file in public/starters/, drawn once: drawing it on every press gave a page with no photo when the picture
// service refused (2 of 3 bakery pages on 2026-12-21).
// The chips are in src/starter-chips.js, which both chat pages show; each page here takes its label and prompt from there.

import { CHIPS, LAB_CHIP } from './starter-chips.js';

// A menu page in the shared look. Each item is one [name, price, text] row.
const menuPage = ({ sections, ...rest }) => ({
  layout: 'menu', look: 'cinematic', accent: 'forest', button: 'Visit us', currency: '€', ...rest,
  sections: sections.map(([name, items]) => ({ name, items: items.map(([n, price, text]) => ({ name: n, price, text })) })),
});

export const STARTERS = [
  {
    ...CHIPS[0],
    photoFile: '/starters/coffee.jpg',
    site: menuPage({
      photo: 'A barista pouring latte art into a ceramic cup on the wooden counter of a cosy coffee shop, an espresso machine and a tray of croissants behind',
      title: 'Bean There',
      tagline: 'Fresh coffee, warm pastries and a good seat by the window.',
      about: 'A small neighbourhood coffee shop. We roast our beans every week and bake every morning, so come in, sit down and stay as long as you like.',
      sections: [
        ['Coffee', [['Espresso', '€2.00', 'A double shot of our house blend.'], ['Cappuccino', '€3.20', 'Espresso with steamed milk and a thick foam.'], ['Flat white', '€3.50', 'A double shot with silky milk.'], ['Iced latte', '€3.80', 'Over ice, with any milk you like.']]],
        ['Tea and more', [['Chai latte', '€3.40', 'Spiced black tea with steamed milk.'], ['Hot chocolate', '€3.20', 'Dark chocolate, whipped cream on request.']]],
        ['From the oven', [['Butter croissant', '€2.40', 'Baked here every morning.'], ['Cinnamon bun', '€2.80', 'Soft, sticky and still warm.'], ['Banana bread', '€2.60', 'A thick slice, toasted if you like.']]],
      ],
      hours: ['Mon-Fri 7:30-18:00', 'Sat-Sun 8:30-16:00'],
    }),
    say: 'Here is your coffee shop website: {link}\n\nIt has a menu with prices, and opening hours. Tell me your shop name, your drinks and prices, your hours, or an email or phone number for your guests, and I will change it.',
  },
  {
    ...CHIPS[1],
    photoFile: '/starters/wedding.jpg',
    site: {
      layout: 'event', look: 'cinematic', accent: 'forest', button: 'RSVP',
      photo: 'An outdoor wedding ceremony set up in a garden at golden hour, white chairs in rows, an arch of white flowers and soft string lights',
      title: 'Anna and Luka are getting married',
      tagline: 'We would love you to celebrate with us.',
      about: 'Join us for the ceremony in the garden, dinner under the lights and dancing until late. Please let us know by 1 May if you can come.',
      when: 'Saturday 12 June 2027 · 15:00',
      where: 'The Garden House by the lake',
      schedule: [['15:00', 'Ceremony', 'In the garden by the lake.'], ['16:30', 'Drinks and photos', 'On the terrace.'], ['18:30', 'Dinner', 'Long tables under the lights.'], ['21:00', 'Dancing', 'Until late.']].map(([time, title, text]) => ({ time, title, text })),
    },
    say: 'Here is your wedding page: {link}\n\nIt has the date, the place and the plan for the day. Tell me your names, the date, the venue, and an email or phone number for the RSVP, and I will put them in.',
  },
  {
    ...CHIPS[2],
    photoFile: '/starters/bakery.jpg',
    site: menuPage({
      photo: 'Fresh sourdough loaves, croissants and fruit tarts on the wooden shelves and counter of a small artisan bakery in warm morning light',
      title: 'Golden Crust Bakery',
      tagline: 'Bread, pastries and cakes, baked fresh every morning.',
      about: 'We start baking at four so the shelves are full when you come in. Everything is made by hand in our own kitchen.',
      sections: [
        ['Bread', [['Sourdough loaf', '€4.50', 'Slow-proved for 24 hours.'], ['Seeded rye', '€4.00', 'Dark, dense and full of seeds.'], ['Baguette', '€1.80', 'Crisp crust, soft inside.']]],
        ['Pastries', [['Butter croissant', '€1.90', 'Flaky, all butter.'], ['Pain au chocolat', '€2.20', 'Two bars of dark chocolate.'], ['Cinnamon roll', '€2.50', 'With a vanilla glaze.']]],
        ['Cakes', [['Apple tart, slice', '€3.20', 'With almond cream.'], ['Chocolate cake, slice', '€3.50', 'Rich and dark.'], ['Whole cake to order', '€28.00', 'Ask us two days ahead.']]],
      ],
      hours: ['Mon-Fri 6:30-18:00', 'Sat 7:00-14:00', 'Sun closed'],
    }),
    say: 'Here is your bakery menu page: {link}\n\nIt has your bread, pastries and cakes with prices, and your opening hours. Tell me your bakery name, what you bake, your prices or your hours, and I will change it.',
  },
];

// The lab report example: a whole written answer, at once, with no model call. It keeps the rule of docs/adr/0011: what can only be
// measured stays "—", and the line under the table asks for it. The visitor's numbers in the next message go to the model.
// Other languages have no text here: their translated prompt goes to the model, which answers in that language.
const LAB = [
  {
    prompt: LAB_CHIP.prompt,
    say: `**Lab report: finding g with a pendulum**

**Goal:** find the acceleration of free fall g from the period of a pendulum.

**You need:** a thread, a small weight, a ruler, a stopwatch.

**Formulas**

- Period: T = t / N, where t is the time of N swings
- From T = 2π√(l / g): g = 4π²l / T²

**Steps**

1. Hang the weight on a thread of length l, measured from the hook to the middle of the weight.
2. Pull it aside a little (up to 10°) and let it go.
3. Time N = 10 full swings, there and back.
4. Do the same for the other two lengths.

| No. | l, m | N | t, s | T, s | g, m/s² |
| --- | --- | --- | --- | --- | --- |
| 1 | 0.25 | 10 | — | — | — |
| 2 | 0.50 | 10 | — | — | — |
| 3 | 1.00 | 10 | — | — | — |

**To measure:** the time t for each length. I do not make these numbers up.

**Conclusion (finish it with your numbers):** the average g is … m/s². The accepted value is 9.81 m/s², so the error is |g − 9.81| / 9.81 · 100% = … %.

Send me your three times and I will fill in the table, work out g and the error, and write the conclusion. For a different lab, send me its task and your measurements.`,
  },
  {
    prompt: 'Зроби лабораторну роботу: визнач g за допомогою маятника',
    say: `**Лабораторна робота: визначення g за допомогою маятника**

**Мета:** визначити прискорення вільного падіння g за періодом коливань маятника.

**Обладнання:** нитка, невеликий тягарець, лінійка, секундомір.

**Формули**

- Період: T = t / N, де t — час N коливань
- З формули T = 2π√(l / g): g = 4π²l / T²

**Хід роботи**

1. Підвісь тягарець на нитці довжиною l (від точки підвісу до середини тягарця).
2. Відхили його трохи (до 10°) і відпусти.
3. Виміряй час N = 10 повних коливань, туди й назад.
4. Повтори для двох інших довжин.

| № | l, м | N | t, с | T, с | g, м/с² |
| --- | --- | --- | --- | --- | --- |
| 1 | 0,25 | 10 | — | — | — |
| 2 | 0,50 | 10 | — | — | — |
| 3 | 1,00 | 10 | — | — | — |

**Треба виміряти:** час t для кожної довжини. Ці числа я не вигадую.

**Висновок (допиши зі своїми числами):** середнє g дорівнює … м/с². Табличне значення 9,81 м/с², тож похибка |g − 9,81| / 9,81 · 100% = … %.

Надішли мені три значення часу, і я заповню таблицю, порахую g та похибку й допишу висновок. Якщо в тебе інша лабораторна, надішли її завдання і свої виміри.`,
  },
];

// Case, spacing and a closing dot or "!" do not make another ask. Trailing marks are cut in a loop, not with /[\s.!]+$/,
// which backtracks on a long run of spaces in the middle (SonarCloud S8786).
const norm = (s) => {
  let t = String(s ?? '').normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
  while (t.endsWith('.') || t.endsWith('!') || t.endsWith(' ')) t = t.slice(0, -1);
  return t;
};

// The example this message is, or null. Only an example sent as it is, as the first message of a chat: anything the visitor
// added ("... called Moon Roast") or a later turn is theirs, and goes to the model as usual.
export const starterFor = (task, history) => exampleOf(STARTERS, task, history);
// The written answer of the lab report example, or null, by the same rule.
export const labFor = (task, history) => exampleOf(LAB, task, history)?.say || null;

function exampleOf(list, task, history = []) {
  const earlier = (Array.isArray(history) ? history : []).filter((m) => m?.role === 'user' && norm(m.content) !== norm(task));
  if (earlier.length || (Array.isArray(history) && history.some((m) => m?.role === 'assistant'))) return null;
  const t = norm(task);
  return list.find((s) => norm(s.prompt) === t) || null;
}

// The answer under the page: the link first, then what the visitor can ask next.
export const starterAnswer = (starter, url) => starter.say.replace('{link}', url);

// What the home page says Chat can do (docs/adr/0032). Only what works today is here, and each number stands in the code too:
// test/home-page.test.js compares them. Every text is in src/i18n-home.js in the other languages of the page.
//
// `go` is what a press does: {ask} puts words in the message box, {attach} opens the file picker (`way` is the homework button that stands first after it), {plugins} opens the plugin list on a
// tab, {open} opens a window of the page, {href} is a link. {translate} asks in the language of the page.
import {LAB_CHIP} from '../../../src/starter-chips.js';
import {COUNTER_ASKS, HOME_ASKS, STARTERS} from '../plus-starters.js';

const LAB = {ask: LAB_CHIP.prompt, translate: true};
export const PLATFORM = 'https://platform.flisk.si';

export const KINDS = [
  {id: 'site', name: 'Websites and apps', does: 'a page with a live link', color: '#ff7a45', icons: ['globe', 'bag', 'chart', 'cursor', 'sparkles'], go: {ask: STARTERS.website}, items: [
    {t: 'A page with a link', p: 'online for 7 days, longer when you keep it', go: {ask: STARTERS.website}},
    {t: 'A small app', p: 'a list, a quiz, a calculator', go: {ask: HOME_ASKS.app}},
    {t: 'An online shop', p: 'a preview first, your own store later', go: {ask: HOME_ASKS.shop}},
  ]},
  {id: 'homework', name: 'Homework', does: 'photos in, steps and answers out', color: '#e0b100', icons: ['camera', 'calc', 'pencil', 'book', 'check'], go: {attach: true}, items: [
    {t: 'Solve it for me', p: 'every step, then the answer', go: {attach: true, way: 'solve'}},
    {t: 'Show two ways', p: 'one task, two methods', go: {attach: true, way: 'two'}},
    {t: 'Solve it with me', p: 'one step at a time', go: {attach: true, way: 'together'}},
  ]},
  {id: 'lab', name: 'Labs and plans', does: 'report, table, drawing', color: '#2fa36b', icons: ['beaker', 'table', 'chart', 'home', 'cube'], go: LAB, items: [
    {t: 'A lab report', p: 'theory, table and conclusion', go: LAB},
    {t: 'A lab from photos', p: 'the table worked out from your data', go: {attach: true}},
    {t: 'A house plan', p: 'plan, views and a 3D model, on your Daytona', go: {ask: HOME_ASKS.house}},
  ]},
  {id: 'picture', name: 'Pictures and video', does: 'drawn from your words', color: '#e0559a', icons: ['photo', 'film', 'brush', 'face', 'sparkles'], go: {ask: COUNTER_ASKS.image}, items: [
    {t: 'A picture', p: 'up to 6 a day, free', go: {ask: COUNTER_ASKS.image}},
    {t: 'A short video', p: 'with a voice, made on your own computer', go: {ask: COUNTER_ASKS.video}},
    {t: 'A meme', p: 'your photo, your words', go: {plugins: 'studio'}},
  ]},
  {id: 'files', name: 'Photos and PDFs', does: 'edited in your browser', color: '#8b6cf6', icons: ['scissors', 'pdf', 'sign', 'copy', 'resize'], go: {plugins: 'studio'}, items: [
    {t: 'Cut out the background', p: 'and crop, turn or resize', go: {plugins: 'studio'}},
    {t: 'Merge, split and sign PDFs', p: 'the file stays on your device', go: {plugins: 'studio'}},
    {t: 'Read the text in a photo', p: 'or in a scanned PDF', go: {plugins: 'studio'}},
  ]},
  {id: 'search', name: 'Search, maps, weather', does: 'looked up while you wait', color: '#2f8fe0', icons: ['search', 'map', 'cloud', 'globe', 'link'], go: {ask: STARTERS.search}, items: [
    {t: 'Search the web', p: 'the answer names its sources', go: {ask: STARTERS.search}},
    {t: 'Find a place', p: 'or the way from one to another', go: {ask: STARTERS.maps}},
    {t: 'The weather', p: 'for any town', go: {ask: STARTERS.weather}},
  ]},
  {id: 'code', name: 'Code', does: 'a pull request after your yes', color: '#16a3a3', icons: ['code', 'branch', 'check', 'list', 'lock'], go: {plugins: 'connect'}, items: [
    {t: 'Change your project', p: 'from the Chat page of a project in Platform', go: {href: PLATFORM}},
    {t: 'Your pull requests', p: 'read from GitHub', go: {ask: 'open my pull requests'}},
    {t: 'Your issues', p: 'read from Linear', go: {ask: 'my issues'}},
  ]},
  {id: 'voice', name: 'Voice and mail', does: 'talk to it, or give it an address', color: '#d0632f', icons: ['mic', 'speaker', 'mail', 'chat', 'wave'], go: {open: 'talk'}, items: [
    {t: 'Talk out loud', p: 'it listens, then answers', go: {open: 'talk'}},
    {t: 'Speak instead of typing', p: 'your words land in the box', go: {open: 'dictate'}},
    {t: 'A mail address for one chat', p: 'for a code or a link from a site', go: {ask: 'Give me a mail address for this'}},
  ]},
];

// The lab of docs/adr/0011: what follows from the page is worked out, what has to be measured stays a dash.
export const LAB_PAGE = {length: 0.25, g: 9.81};
export const PAGE = [['Length of the thread', '0.25 m'], ['Gravity', '9.81 m/s²'], ['Swings', '10'], ['Time of 10 swings', '?'], ['Period', '?']];
export const PAPER = [['Length of the thread', 'given', '0.25 m'], ['Period in theory', 'worked out', '1.00 s'], ['Time of 10 swings', 'to measure', '—'], ['Period from it', 'to measure', '—']];
export const TESTED = {right: 137, of: 141};

// What Chat does one after another. `modes` are the three choices above the message box (docs/adr/0002).
export const JOBS = [
  {id: 'site', name: 'Make a website', hint: 'up to 8 steps', modes: true, steps: ['Plans the page', 'Writes it', 'Looks at it and repairs it', 'Puts it online', 'Gives you the link'], note: 'Up to 8 steps on the free AI and 16 on your own.'},
  {id: 'homework', name: 'Solve a lab', hint: 'part by part', steps: ['Reads the photos', 'Lists the parts', 'Solves them one by one', 'Fills in the table', 'Says what you have to measure'], note: 'The first words can take 1 to 2 minutes. After that you read along.'},
  {id: 'house', name: 'Draw a house', hint: 'about a minute', steps: ['Works out the rooms', 'Starts your Daytona computer', 'Draws the plan and four views', 'Saves the 3D model', 'Stops the computer'], note: 'It needs a Daytona account that you connect once.'},
  {id: 'code', name: 'Change your code', hint: 'one change at a time', steps: ['Reads the files it needs', 'Writes one change', 'Shows you every line', 'Waits for your yes', 'Opens a pull request'], note: 'One change holds at most 30 files. Nothing is saved before you press the button.', wait: 3},
];
export const FIRST = {fast: null, ask: 'Asks you three questions', long: 'Gives a quick answer first'};

export const CONNECT = [
  {n: 'GitHub', logo: 'github', tag: 'sign in', p: 'your pull requests', go: {plugins: 'connect'}},
  {n: 'Linear', logo: 'linear', tag: 'sign in', p: 'your issues', go: {plugins: 'connect'}},
  {n: 'Flisk Platform', logo: 'platform', tag: 'sign in', p: 'the code of your project', go: {href: PLATFORM}},
  {n: 'OpenRouter', logo: 'openrouter', tag: 'free account', p: 'your own free answers', go: {open: 'model'}},
  {n: 'Claude', logo: 'claude', tag: 'your key', p: 'answers from your account', go: {open: 'model'}},
  {n: 'OpenAI', logo: 'openai', tag: 'your key', p: 'answers from your account', go: {open: 'model'}},
  {n: 'Daytona', logo: 'daytona', tag: 'your key', p: 'a computer for big tasks', go: {open: 'computers'}},
  {n: 'E2B', logo: 'e2b', tag: 'your key', p: 'a computer for big tasks', go: {open: 'computers'}},
  {n: 'Upstash', logo: 'upstash', tag: 'your key', p: 'a computer for big tasks', go: {open: 'computers'}},
  {n: 'Isorun', logo: 'isorun', tag: 'your key', p: 'a computer for big tasks', go: {open: 'computers'}},
];

// [name, signed in, guest] a day, from src/limits.js and src/photo.js.
export const FREE_DAY = [['Free tasks', 20, 10], ['Computer tasks', 20, 10], ['Pictures', 6, 6], ['Dictation', 60, 20], ['Voice talk', 100, 30], ['Searches and connectors', 300, 100]];

export const KEPT = [['Your chats', 'in this browser'], ['A page you made', '7 days'], ['A picture', '30 days'], ['The start of each task', '90 days, no name']];
export const ASKS = [['Saving to GitHub', 'your yes'], ['Reading a mail', 'your yes'], ['Using a paid AI', 'your choice']];
export const NOT_YET = [['Google Drive, Slack, Notion', 'not yet'], ['An Archicad file', 'not yet'], ['Work that takes days', 'Flisk Code']];

const texts = (v) => (Array.isArray(v) ? v.flatMap(texts) : v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => (['id', 'color', 'icons', 'go', 'logo', 'n'].includes(k) ? [] : texts(x))) : typeof v === 'string' ? [v] : []);
// Names, numbers and units are the same in every language.
const SAME = /^(?:[\d.,]+(?: ?(?:m|s|m\/s²))?|[?—]|Flisk Code)$/;
export const homeTexts = () => [...new Set(texts([KINDS, PAGE, PAPER, JOBS, FIRST, CONNECT, FREE_DAY, KEPT, ASKS, NOT_YET]))].filter((s) => !SAME.test(s));

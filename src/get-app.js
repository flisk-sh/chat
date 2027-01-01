// /app: how to install Chat on each device, and the button that does it where the browser can
// (flisk-sh/.github ADR 0026). Only what can be installed today is listed.
import { ICON_HEAD } from './page.js';

const ROWS = [
  ['Android', 'In Chrome, open the menu and choose "Add to home screen", then "Install".', true],
  ['iPhone, iPad', 'In Safari, press Share, then "Add to Home Screen".', false],
  ['Windows', 'In Chrome or Edge, press the install icon at the right of the address bar.', true],
  ['Mac', 'In Safari, choose File, then "Add to Dock". In Chrome or Edge, press the install icon in the address bar.', true],
  ['Linux', 'In Chrome or Edge, press the install icon at the right of the address bar.', true],
];

const SCRIPT = `let offer=null;const show=()=>{for(const b of document.querySelectorAll('[data-install]'))b.hidden=!offer};
addEventListener('beforeinstallprompt',(e)=>{e.preventDefault();offer=e;show()});addEventListener('appinstalled',()=>{offer=null;show()});
addEventListener('click',(e)=>{if(!offer||!e.target.closest('[data-install]'))return;offer.prompt();offer=null;show()});`;

const row = ([device, how, prompt]) =>
  `<tr><th scope="row">${device}</th><td>${prompt ? '<button type="button" data-install data-flisk-event="install" hidden>Install</button>' : ''}<div>${how.replace(/"/g, '&quot;')}</div></td></tr>`;

export const getAppPage = () => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Get the app - Flisk Chat</title><meta name="description" content="Install Flisk Chat on your phone or computer. Free, no store.">
${ICON_HEAD}<link rel="manifest" href="/manifest.webmanifest"><link rel="stylesheet" href="https://flisk.si/assets/fonts/flisk-sans.css?v=2">
<script defer data-domain="chat.flisk.si" src="https://flisk.sh/a.js"></script>
<script src="https://flisk.si/assets/bar.js" data-product="Chat" data-icon="chat" data-accent="#2F7D4A" defer></script><script src="https://flisk.si/assets/footer.js" defer></script>
<style>:root{color-scheme:light dark}body{margin:0;font:17px/1.5 'Flisk Sans',system-ui,sans-serif}main{max-width:720px;margin:0 auto;padding:24px 16px 48px}h1{font-size:28px;margin:12px 0}
table{width:100%;border-collapse:collapse}th,td{text-align:left;vertical-align:top;padding:12px 12px 12px 0;border-bottom:1px solid #8884}th[scope=row]{white-space:nowrap}
a{color:#2F7D4A}@media(prefers-color-scheme:dark){a{color:#7fd09a}}
button{min-height:44px;padding:0 20px;border-radius: var(--radius);border:0;background:#2F7D4A;color:#fff;font:inherit;cursor:pointer;margin-bottom:8px}button[hidden]{display:none}</style></head>
<body><main><p><a href="/">&larr; Back to Chat</a></p><h1>Get the app</h1><p>Chat installs from your browser, with its own icon and window. It is free and needs no store.</p>
<table><thead><tr><th scope="col">Your device</th><th scope="col">How to install</th></tr></thead><tbody>${ROWS.map(row).join('')}</tbody></table></main>
<script>${SCRIPT}</script></body></html>`;

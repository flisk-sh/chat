// Connectors in plugins/catalog.json (group "Connectors"). A typed or spoken request for one is answered by chat itself, never
// by the model, so it cannot pretend to post to Slack or read Linear:
//   ready ones (GitHub, Linear, web search, maps, weather) are run by the server, POST /api/connector (src/connectors.js);
//   coming-soon ones (Slack, Drive, Notion, Thor commerce) get a plain "not connected yet".
import catalog from '../../plugins/catalog.json';
import { parseCommerceCommand } from 'flisk-connectors/client/commerce.js';
import { parseGdriveCommand } from '../../src/plugin-gdrive.js';
import { parseGithubCommand } from 'flisk-connectors/client/github.js';
import { parseLinearCommand } from 'flisk-connectors/client/linear.js';
import { parseMapsCommand } from 'flisk-connectors/client/maps.js';
import { parseNotionCommand } from 'flisk-connectors/client/notion.js';
import { parseSearchCommand } from 'flisk-connectors/client/web-search.js';
import { parseSlackCommand } from 'flisk-connectors/client/slack.js';
import { parseWeatherCommand } from 'flisk-connectors/client/weather.js';

// Each connector's own parser, keyed by its catalog id. A match means the person asked that connector to do something.
const PARSERS = { slack: parseSlackCommand, linear: parseLinearCommand, github: parseGithubCommand, 'google-drive': parseGdriveCommand, notion: parseNotionCommand, search: parseSearchCommand, maps: parseMapsCommand, weather: parseWeatherCommand, commerce: parseCommerceCommand };

export const CONNECTORS = catalog.plugins.filter((p) => p.group === 'Connectors');
export const SETUP_FREE_CONNECTORS = CONNECTORS.filter((p) => p.status === 'ready' && p.id !== 'github' && p.id !== 'linear');

// { id, title, live, action, args } or null. args is what the parser read (cmd plus its fields); live says the server can run it.
export function parseConnectorCommand(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length > 200) return null;
  for (const p of CONNECTORS) {
    const args = PARSERS[p.id]?.(raw);
    if (args) return { id: p.id, title: p.title, live: p.status === 'ready', action: args.cmd, args };
  }
  return null;
}

export const connectorReply = (c) => `${c.title} is not connected to Flisk Chat yet, so nothing was sent or read.`;
export const connectorWorking = (c) => `Asking ${c.title}…`;

// Runs a live connector on the server. Always gives { ok, text } (markdown), also when the network or the server fails.
export async function runLiveConnector(c, fetchImpl = fetch) {
  try {
    const res = await fetchImpl('/api/connector', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: c.id, ...c.args }) });
    const j = await res.json().catch(() => null);
    if (j && typeof j.text === 'string') return j;
    if (res.status === 429) return { ok: false, text: "You have used today's connector requests. Try again tomorrow." };
    return { ok: false, text: res.status === 401 ? 'Reload the page and try again.' : 'That did not work. Try again in a minute.' };
  } catch {
    return { ok: false, text: 'Could not reach chat. Check your connection and try again.' };
  }
}

const APPROVE_ERRORS = {
  not_connected: 'the service is not connected. Connect it, then ask again.',
  needs_reconnect: 'the connection expired. Connect the service again, then ask again.',
  upstream: 'the service could not answer just now. Ask again in a minute.',
  args: 'check the request and ask again.',
};

// Approves a write or spend a connector held for the person (ADR 0005). Always gives { ok, text }; the server does the provider call once,
// so with retry: true the card keeps its button: a second press can never run the action twice.
export async function approvePending(id, fetchImpl = fetch, { code = false } = {}) {
  try {
    const res = await fetchImpl(`/api/connectors/pending/${encodeURIComponent(id)}/approve`, { method: 'POST' });
    const j = await res.json().catch(() => null);
    if (code) return savedCode(res, j);
    if (res.ok) {
      const made = j?.result?.data ?? j?.result;
      const url = typeof made?.url === 'string' && made.url.startsWith('https://linear.app/') ? made.url : '';
      return { ok: true, text: 'Done. The action ran once, with your approval.', ...(url ? { url, label: String(made.identifier || 'Open it').slice(0, 40) } : {}) };
    }
    if (res.status === 410) return { ok: false, text: 'This request expired or was already used. Ask again if you still want it.' };
    // The sentence the service sent says more than its code.
    const why = typeof j?.message === 'string' && j.message ? j.message.slice(0, 200) : APPROVE_ERRORS[j?.error] || (/\s/.test(j?.error || '') ? j.error : null); // a bare code ("rate_limited") tells a person nothing
    return typeof why === 'string' ? { ok: false, text: `Not approved: ${why}` } : { ok: false, retry: true, text: 'That did not work. Try again in a minute.' };
  } catch {
    return code ? UNSURE : { ok: false, retry: true, text: 'Could not reach chat. Check your connection and try again.' };
  }
}

// What "Save to GitHub" did (docs/adr/0028). When no answer came, the change may be saved all the same: never "failed", never a second press.
const UNSURE = { ok: false, text: 'No answer came, so it is not known whether this was saved. Look at the pull requests on GitHub before you ask again.' };
const githubUrl = (u) => (typeof u === 'string' && u.startsWith('https://github.com/') ? u : '');
function savedCode(res, j) {
  if (res.ok) {
    const made = j?.result?.data ?? j?.result;
    const pull = githubUrl(made?.pullRequest?.url);
    const url = pull || githubUrl(made?.openPullRequestAt);
    return { ok: true, text: pull ? 'Saved to GitHub. It goes live only when you merge it there.' : 'Saved to GitHub on its own branch. Open the pull request there.', ...(url ? { url, label: 'Open the pull request' } : {}) };
  }
  const why = typeof j?.message === 'string' ? j.message.slice(0, 300) : '';
  if (res.status === 410) return { ok: false, again: true, text: 'This change was not saved in 10 minutes, or it was answered already.' };
  if (res.status === 409 && (j?.error === 'not_connected' || j?.error === 'needs_reconnect')) return { ok: false, url: '/connect/github', label: 'Connect GitHub', text: 'Nothing was saved, because GitHub is not connected any more.' };
  if (res.status === 409) return { ok: false, again: true, text: 'Nothing was saved, because the branch changed in the meantime.' };
  if (res.status === 503) return { ok: false, text: 'Nothing was saved. Saving to GitHub is not available yet.' };
  if (res.status >= 500) return UNSURE;
  let url = /https:\/\/github\.com\/[^\s"<>]+/.exec(why)?.[0] || '';
  while (/[.,)]$/.test(url)) url = url.slice(0, -1);
  return { ok: false, text: why || 'Nothing was saved. Ask again.', ...(url ? { url, label: 'Choose the repository on GitHub' } : {}) };
}

// The person's "Do not save": connectors forgets the change.
export async function refusePending(id, fetchImpl = fetch) {
  try {
    const res = await fetchImpl(`/api/connectors/pending/${encodeURIComponent(id)}/refuse`, { method: 'POST' });
    if (res.ok || res.status === 410) return { ok: res.ok, text: res.ok ? 'Not saved. Nothing changed on GitHub.' : 'This change was not saved in 10 minutes, or it was answered already.' };
  } catch { /* said below */ }
  return { ok: false, retry: true, text: 'That did not work. Try again in a minute.' };
}

// gel:no-site-chrome a redirect page that submits itself
// Connect a Thor store from chat, through connectors.flisk.si: it runs Thor's consent page and keeps the grant in its vault. Chat only
// sends the visitor there and reads through the gateway. login.flisk.si takes no part (flisk-sh/connectors ADR 0142, step 3).
import { connectorsOrigin, mintAppToken, readAction } from './connectors-gateway.js';

// The one connector this file connects and reads. ADR 0106: the admin connector connectors/thor.json (read only, direct OAuth). The
// storefront grant is commerce's and is not used here. Connect and read must name the same connector, or the grant saved by the
// connect is never found by the reads (409 not_connected).
export const THOR_CONNECTOR = 'thor';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// With CONNECTORS_GATEWAY on: a page that POSTs a form to connectors.flisk.si/connect/thor/start with a fresh manage token (field t, in the
// body, never in a URL) and return = this chat's home (ADR 0106: the admin connector thor). The connectors service then runs Thor's
// consent (direct OAuth) and stores the grant in its vault under THOR_CONNECTOR.
// Null when no token can be minted (the caller sends the visitor to sign in). The token is short lived and sent to its own origin only.
export async function thorGatewayStart(env, login, origin, now = Date.now()) {
  const token = await mintAppToken(env, login, ['manage'], now);
  if (!token) return null;
  const action = `${connectorsOrigin(env)}/connect/${THOR_CONNECTOR}/start`;
  const back = new URL('/?connected=thor', origin).href;
  const page = `<!doctype html><meta charset="utf-8"><title>Connecting Thor</title><form id="f" method="post" action="${esc(action)}"><input type="hidden" name="t" value="${esc(token)}"><input type="hidden" name="return" value="${esc(back)}"><noscript><button>Continue to Thor</button></noscript></form><script>document.getElementById("f").submit()</script>`;
  return new Response(page, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': `default-src 'none'; script-src 'unsafe-inline'; form-action ${connectorsOrigin(env)}; frame-ancestors 'none'` } });
}

// With CONNECTORS_GATEWAY on: the Thor projects this login can reach (no project), or the stores of one project (discover_store), read
// through the gateway. Answers the gateway's answer as { status, body } with its data unwrapped.
export async function thorGatewayStores(env, login, project = '', fetchImpl = fetch, now = Date.now()) {
  const r = project
    ? await readAction(env, login, THOR_CONNECTOR, 'discover_store', { project }, fetchImpl, now)
    : await readAction(env, login, THOR_CONNECTOR, 'projects_list', {}, fetchImpl, now);
  if (r.status !== 200) return { status: r.status, body: r.body };
  return { status: 200, body: r.body?.result?.data ?? { error: 'the connectors service sent no data' } };
}

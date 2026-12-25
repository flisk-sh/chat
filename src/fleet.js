// Chat's view of fleet.flisk.si: a trusted site that signs users in itself and calls fleet for them. Every call is signed for one
// person and one action (a JWT, flisk-sh/connectors ADR 0129) with chat's FS1_KEY_<time>.
// One computer (pod) per task: start on the first action, stop at the end, unless the task shared the running app (share.js).
// The routes for pod actions come from fleet's connector file (capabilities/fleet.json).
import { CAPABILITIES } from './capabilities.generated.js';
import { newestKey, signServiceJwt } from './service-jwt.js';
import { friendlyUrl } from './share.js';

export const UNREACHABLE = 'chat could not reach fleet, try again in a minute';

const ROUTES = Object.fromEntries(CAPABILITIES.find((m) => m.service === 'fleet').capabilities.map((c) => [c.id, c.http]));

// The routes that file does not list.
Object.assign(ROUTES, { pod_share: 'POST /v1/pods/{id}/public', connections: 'GET /v1/connections', connect_provider: 'PUT /v1/connections/{id}' });

async function proof(env, base, { iss, login, githubId, action, why }) {
  const key = newestKey(env);
  if (!key) throw new Error('chat has no signing key for fleet (FS1_KEY_<time>)');
  const token = await signServiceJwt({ iss, kid: key.kid, aud: new URL(base).origin, login, githubId, action, why }, key.privateKey, Date.now() / 1000);
  return { authorization: `Bearer ${token}` };
}

// iss: who signs. Always chat, except chat's own live test, which has its own key and its own place in fleet's caller list.
// githubId: the person's number at GitHub, from the session, the people table or a GitHub webhook. Left out when not known.
export function fleetClient(env, login, fetchImpl = fetch, { iss = 'chat', githubId = null } = {}) {
  const base = (env.FLEET_URL || 'https://fleet.flisk.si').replace(/\/$/, '');
  // "pod_run" and a pod id -> POST /v1/pods/<id>/run
  const call = async (action, id, body, { query = '', timeoutMs = 10_000, why = 'person' } = {}) => {
    const [method, path] = ROUTES[action].split(' ');
    const signed = await proof(env, base, { iss, login, githubId, action, why }).catch((e) => ({ error: e.message }));
    if (signed.error) return { status: 500, data: {}, error: signed.error };
    const headers = { ...signed, 'content-type': 'application/json', 'user-agent': 'flisk-chat' };
    // A network failure (fleet down, DNS, timeout) is an answer like any other: callers already check `.error`, and the person
    // gets a message they can act on instead of an unhandled exception.
    const res = await fetchImpl(`${base}${path.replace('{id}', () => encodeURIComponent(id))}${query}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    }).catch(() => null);
    if (!res) return { status: 502, data: {}, error: UNREACHABLE };
    const data = await res.json().catch(() => ({}));
    return { status: res.status, data, error: res.status >= 400 ? data.error || `fleet answered ${res.status}` : null };
  };
  return {
    // Throws when fleet cannot be reached or answers 4xx/5xx (callers use .catch to tell "no answer" from "no computers").
    connections: async () => {
      const r = await call('connections', '', undefined, { timeoutMs: 8_000 });
      if (r.error) throw new Error(r.error);
      return r.data.connections || {};
    },
    connect: async (provider, key) => call('connect_provider', provider, { key }),
    // order: provider ids to use, in this order; empty means fleet picks the cheapest of the connected ones.
    // public: a computer that can later give a port a public URL (share.js). Fleet starts a normal one where that is not possible.
    start: async (order = []) => call('pod_create', '', { cpu: 2, ram: 4, public: true, ...(order.length ? { order } : {}) }),
    share: async (id, port, startup) => {
      const r = await call('pod_share', id, { port, startup });
      if (r.data?.url && env.APP_HOST) r.data.url = friendlyUrl(r.data.url, env.APP_HOST); // https://name-3000.app.flisk.si instead of the provider's address
      return r;
    },
    // seconds: how long this command may run (default 60). The call to fleet waits a little longer; a short wait is a poll.
    run: async (id, command, { seconds = 0 } = {}) => call('pod_run', id, { command, timeout: seconds || 60 }, seconds ? { timeoutMs: (seconds + 8) * 1000 } : {}),
    write: async (id, path, content) => call('pod_write_file', id, { path, content }),
    read: async (id, path) => call('pod_read_file', id, undefined, { query: `?path=${encodeURIComponent(path)}` }),
    // why: 'cleanup' when chat stops a computer by itself and nobody asked.
    stop: async (id, why = 'person') => call('pod_stop', id, undefined, { why }),
  };
}

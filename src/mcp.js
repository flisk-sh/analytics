// A small MCP server (JSON-RPC over HTTP POST, no sessions) so an agent can add a site, get the install steps and read the numbers.
import { DEFAULT_PANELS, PANELS, RANGES, siteStats, sitesOverview, validDomain } from './stats.js';
import { addSite, listDomains, ownerOf } from './sites.js';
import { snippets } from './ui.js';
import { heatmap } from './heatmap.js';

const PANEL_NAMES = [...Object.keys(PANELS), 'insights'];
export const SERVER_INFO = { name: 'flisk-analytics', version: '1.0.0' };
export const TOOLS = [
  { name: 'list_sites', annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, title: 'List your sites', description: 'List your websites with daily visitors in the last 30 days.', inputSchema: { type: 'object', properties: {} } },
  { name: 'add_site', annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }, title: 'Add a website', description: 'Register a website (domain only, like flisk.sh) and get the install snippets. Safe to call again.', inputSchema: { type: 'object', properties: { domain: { type: 'string' } }, required: ['domain'] } },
  { name: 'install_snippet', annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, title: 'Get the install snippet', description: 'The script tag and the one-command Jekyll installer for a site you already added.', inputSchema: { type: 'object', properties: { site: { type: 'string' } }, required: ['site'] } },
  { name: 'site_stats', annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, title: 'Read site stats', description: 'Daily visitors (once per day each, days added up), visits, pageviews, bounce rate, duration, the top lists and plain-sentence insights for one site.', inputSchema: { type: 'object', properties: { site: { type: 'string' }, range: { type: 'string', enum: Object.keys(RANGES), default: '30d' }, panels: { type: 'array', items: { type: 'string', enum: PANEL_NAMES }, description: `Default: ${DEFAULT_PANELS.join(', ')}` } }, required: ['site'] } },
  { name: 'click_heatmap', annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }, title: 'Read the click heatmap', description: 'The click heatmap of one page as data: every click (x as a share of page width, y in px, page height, viewport, device, element, section id, link target, dead or not), the clicks summed by section and by element, the dead-click spots, scroll depth and short sentences on what stands out. Use it to say what to change on a page.', inputSchema: { type: 'object', properties: { site: { type: 'string' }, page: { type: 'string', default: '/' }, dev: { type: 'string', enum: ['all', 'desktop', 'mobile'], default: 'all' }, days: { type: 'integer', minimum: 1, maximum: 30, default: 30 }, limit: { type: 'integer', minimum: 0, maximum: 2000, default: 500, description: 'Most raw clicks to return. 0 for the sums only.' } }, required: ['site'] } },
];

const text = (value, isError = false) => ({ content: [{ type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) }], ...(isError ? { isError: true } : {}) });

async function mine(env, login, site) {
  if (!validDomain(site) || (await ownerOf(env, site)) !== login) throw new Error(`${site} is not in your list. Call add_site first.`);
}

async function call(env, login, name, args = {}) {
  if (name === 'list_sites') {
    const domains = await listDomains(env, login);
    try { return text({ sites: await sitesOverview(env, domains) }); } catch { return text({ sites: domains.map((domain) => ({ domain })), note: 'stats unavailable' }); }
  }
  if (name === 'add_site') {
    const r = await addSite(env, login, args.domain);
    return r.error ? text(r.error, true) : text({ domain: r.domain, created: r.created, install: snippets(r.domain) });
  }
  if (name === 'install_snippet') { await mine(env, login, args.site); return text(snippets(args.site)); }
  if (name === 'site_stats') {
    await mine(env, login, args.site);
    const out = await siteStats(env, args.site, args.range || '30d', [...(args.panels || DEFAULT_PANELS), 'insights']);
    return out ? text(out) : text('Unknown range. Use today, 7d, 30d or 12m.', true);
  }
  if (name === 'click_heatmap') {
    await mine(env, login, args.site);
    return text(await heatmap(env, args.site, args));
  }
  throw Object.assign(new Error(`Unknown tool ${name}`), { code: -32602 });
}

// 2026-07-28 is stateless: no initialize, every request names its version. Older clients still open with initialize.
const MODERN = '2026-07-28';
const LEGACY = ['2025-06-18', '2025-03-26', '2024-11-05'];
const VERSIONS = [MODERN, ...LEGACY];
const META_VERSION = 'io.modelcontextprotocol/protocolVersion';
const META_SERVER = 'io.modelcontextprotocol/serverInfo';
// The tool list only changes with a deploy.
const CACHE = { ttlMs: 3_600_000, cacheScope: 'public' };

const reply = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message, data) => ({ jsonrpc: '2.0', id, error: { code, message, ...(data ? { data } : {}) } });

/** The error for a request whose `_meta` names a version this server cannot speak, or whose headers disagree with it. */
function versionError(msg, headers) {
  const version = msg.params?._meta?.[META_VERSION];
  if (version === undefined) return null;
  const header = headers.get('mcp-protocol-version');
  const method = headers.get('mcp-method');
  if (header !== null && header !== version) return fail(msg.id ?? null, -32020, `MCP-Protocol-Version header (${header}) does not match the request (${version})`);
  if (!VERSIONS.includes(version)) return fail(msg.id ?? null, -32022, `Unsupported protocol version: ${version}`, { supported: VERSIONS, requested: version });
  if (method !== null && method !== msg.method) return fail(msg.id ?? null, -32020, `Mcp-Method header (${method}) does not match the request (${msg.method})`);
  return null;
}

export async function mcpResponse(request, env, login, { probeOnly = false } = {}) {
  const send = (body, status = 200) => new Response(body === null ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  if (request.method !== 'POST') return new Response(null, { status: 405, headers: { allow: 'POST' } });
  let msg;
  try { msg = JSON.parse(await request.text()); } catch { return send(fail(null, -32700, 'Parse error'), 400); }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0') return send(fail(msg?.id ?? null, -32600, 'Invalid request'), 400);
  if (msg.id === undefined) return new Response(null, { status: 202 }); // a notification
  const bad = versionError(msg, request.headers);
  if (bad) return send(bad, 400);
  const modern = (msg.params?._meta?.[META_VERSION] ?? request.headers.get('mcp-protocol-version')) === MODERN;
  // 2026-07-28 wants `resultType` on every result and the server's name beside it.
  const ok = (result) => send(reply(msg.id, modern ? { resultType: 'complete', ...result, _meta: { [META_SERVER]: SERVER_INFO } } : result));
  if (msg.method === 'initialize') {
    const asked = msg.params?.protocolVersion;
    return ok({ protocolVersion: LEGACY.includes(asked) ? asked : LEGACY[0], capabilities: { tools: {} }, serverInfo: SERVER_INFO });
  }
  // The 2026-07-28 discovery call: clients and scanners in auto mode ask it before initialize.
  if (msg.method === 'server/discover') return send(reply(msg.id, { resultType: 'complete', supportedVersions: VERSIONS, capabilities: { tools: {} }, serverInfo: SERVER_INFO, _meta: { [META_SERVER]: SERVER_INFO }, ...CACHE }));
  if (msg.method === 'ping') return ok({});
  if (msg.method === 'tools/list') return ok(modern ? { tools: TOOLS, ...CACHE } : { tools: TOOLS });
  if (msg.method === 'tools/call') {
    if (probeOnly) return send(fail(msg.id, -32001, "This is GEL's probe key: it can list the tools but not call them."));
    try { return ok(await call(env, login, msg.params?.name, msg.params?.arguments)); } catch (e) {
      return e.code ? send(fail(msg.id, e.code, e.message)) : ok(text(e.message || 'failed', true));
    }
  }
  return send(fail(msg.id, -32601, 'Method not found'));
}

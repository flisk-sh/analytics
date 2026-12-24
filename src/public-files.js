import { serverCardJson } from './server-card.js';
import { openapiJson } from './openapi.js';
import { ICON_SVG, TOUCH_PNG_BASE64 } from './icon.js';
// The icon is delivered from flisk-sh/flisk-emoji as src/icon.js (docs/adr/0003 there); do not draw it here.
const TOUCH_ICON = Uint8Array.from(atob(TOUCH_PNG_BASE64), (c) => c.charCodeAt(0));
const TYPES = {
  '/favicon.ico': 'image/svg+xml',
  '/apple-touch-icon.png': 'image/png',
  '/sitemap.xml': 'application/xml; charset=utf-8',
  '/llms.txt': 'text/plain; charset=utf-8',
  '/robots.txt': 'text/plain; charset=utf-8',
  '/.well-known/security.txt': 'text/plain; charset=utf-8',
  '/openapi.json': 'application/json; charset=utf-8',
  '/.well-known/mcp-server-card.json': 'application/json; charset=utf-8',
  '/.well-known/mcp/server-card.json': 'application/json; charset=utf-8',
};

// security.txt says Expires half a year ahead of today (RFC 9116 wants under a year), so it never runs out and nobody
// has to bump a date by hand.
export function publicFile(path, method, origin) {
  if (!Object.hasOwn(TYPES, path)) return null;
  if (method !== 'GET' && method !== 'HEAD') return new Response(null, { status: 405, headers: { allow: 'GET, HEAD' } });
  const home = new URL('/', origin).href;
  const hiHome = new URL('/hi/', origin).href;
  // Every URL lists the whole set, itself included.
  const alternates = [['en', home], ['hi', hiHome], ['x-default', home]].map(([l, u]) => `<xhtml:link rel="alternate" hreflang="${l}" href="${u}"/>`).join('');
  const bodies = {
    '/favicon.ico': ICON_SVG,
    '/apple-touch-icon.png': TOUCH_ICON,
    '/sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml"><url><loc>${home}</loc>${alternates}</url><url><loc>${hiHome}</loc>${alternates}</url></urlset>
`,
    '/llms.txt': `# Flisk Analytics

Cookieless web analytics for your websites, using a Cloudflare Worker and Analytics Engine.

## When to use

- You run a site with the Flisk Analytics script and want its visitors, sources, top pages, countries, clicks or event log as data.
- You want to add a new site and get its install snippet, or check that the first pageview arrived.
- Not for sites that do not load the script: there is no crawling and no public data.

## Links

- [Sign in](${home}): anyone with a GitHub account, free, with daily limits. Dashboards and site data are private.
- [Source and setup](https://github.com/flisk-sh/analytics): tracker installation and local development.
- OpenAPI: ${home}openapi.json, every HTTP call with its parameters and errors (each error has a code and a hint).
- MCP: ${home}mcp. Requires Authorization: Bearer <key>, made in the signed-in cabinet at /tokens.
- Authenticated tools: list_sites, add_site, install_snippet, site_stats, stuck_visitors (who looks stuck and their steps, all sites), click_heatmap. The same key works on /api/sites, /api/stats, /api/stuck, /api/clicks and /api/heatmap (a page's clicks by section and element, dead clicks and scroll depth as JSON), and /api/endowment (visitor counts for one custom event, for gel endowment).
`,
    '/robots.txt': `User-agent: *
Allow: /$
Allow: /hi/$
Disallow: /
Sitemap: ${home}sitemap.xml
`,
    '/.well-known/security.txt': `Contact: mailto:security@flisk.si
Expires: ${new Date(Math.floor(Date.now() / 86400e3) * 86400e3 + 180 * 86400e3).toISOString()}
Preferred-Languages: en
Canonical: ${home}.well-known/security.txt
`,
    '/openapi.json': openapiJson(origin),
    '/.well-known/mcp-server-card.json': serverCardJson(origin),
    '/.well-known/mcp/server-card.json': serverCardJson(origin),
  };
  return new Response(method === 'HEAD' ? null : bodies[path], {
    headers: { 'content-type': TYPES[path], 'cache-control': path === '/apple-touch-icon.png' ? 'public, max-age=86400' : 'public, max-age=3600', 'x-content-type-options': 'nosniff' },
  });
}

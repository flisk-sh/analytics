import { serverCardJson } from './server-card.js';
import { openapiJson } from './openapi.js';
// Flisk's existing icon: https://github.com/flisk-sh/flisk.si/blob/main/assets/favicon.svg
const FAVICON = "<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\" viewBox=\"0 0 64 64\">\n  <defs>\n    <linearGradient id=\"bg\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">\n      <stop offset=\"0\" stop-color=\"#040A12\"/>\n      <stop offset=\"0.6\" stop-color=\"#07131D\"/>\n      <stop offset=\"1\" stop-color=\"#0B2A22\"/>\n    </linearGradient>\n    <linearGradient id=\"bolt\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\">\n      <stop offset=\"0\" stop-color=\"#6EE7A0\"/>\n      <stop offset=\"1\" stop-color=\"#22C55E\"/>\n    </linearGradient>\n  </defs>\n  <rect width=\"64\" height=\"64\" rx=\"14\" fill=\"url(#bg)\"/>\n  <g transform=\"translate(32 32) scale(0.6) translate(-276 -91)\">\n    <polygon points=\"283,50 252,98 273,98 261,132 300,82 278,82\" fill=\"url(#bolt)\"/>\n  </g>\n</svg>\n";
// Flisk touch icon from https://tools.flisk.si/apple-touch-icon.png
const TOUCH_ICON = Uint8Array.from(atob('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'), (char) => char.charCodeAt(0));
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
    '/favicon.ico': FAVICON,
    '/apple-touch-icon.png': TOUCH_ICON,
    '/sitemap.xml': `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml"><url><loc>${home}</loc>${alternates}</url><url><loc>${hiHome}</loc>${alternates}</url></urlset>
`,
    '/llms.txt': `# Flisk Analytics

Cookieless web analytics for the Flisk sites, using a Cloudflare Worker and Analytics Engine.

## When to use

- You run a site with the Flisk Analytics script and want its visitors, sources, top pages, countries, clicks or event log as data.
- You want to add a new site and get its install snippet, or check that the first pageview arrived.
- Not for sites that do not load the script: there is no crawling and no public data.

## Links

- [Sign in](${home}): GitHub sign-in is limited to allowed logins; dashboards and site data are private.
- [Source and setup](https://github.com/flisk-sh/analytics): tracker installation and local development.
- OpenAPI: ${home}openapi.json, every HTTP call with its parameters and errors (each error has a code and a hint).
- MCP: ${home}mcp. In claude.ai, add it as a custom connector and sign in (OAuth). Elsewhere send Authorization: Bearer <key>, made in the signed-in cabinet at /tokens.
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

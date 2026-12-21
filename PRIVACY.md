# Privacy

This page says what this app stores and who it talks to. GEL first wrote it from what the code does; it is now kept by hand because the MCP call count is stored in a Durable Object, which GEL's generator does not read.

## What is stored

The database holds these tables and fields:

- `clicks`: cta, href, ph, sec, tag, txt, vw
- `hidden_visits`: before, city, country, os, owner
- `owner_marks`: day, owner
- `scrolls`: day, depth, dev, n, page, site

A Cloudflare Durable Object holds a count of MCP tool calls: for each tool, its name and a number. Nothing about the call is stored: no key, login, site, IP address, arguments or result. Calls with GEL's own user agent are not counted. The total is public at /api/count.

## Cookies

The app sets these cookies: `fa_sess`, `max-age`.

Lifetime found in the code: 120 seconds, 600 seconds, 7 days.

## Other services

The code calls or loads these hosts:

- analytics.flisk.si (a script: analytics.flisk.si/a.js)
- flisk.sh
- flisk.si (a script: flisk.si/assets/bar.js)
- fonts.googleapis.com

## Signing in

Sign-in goes through github.com (GitHub).

## What is public

- Hindi for the public landing page at /hi/ (English stays the default at /).
- The Hindi landing page is public, like the signed-out English one at /.
- The signed-out pages are public: give them a description so search results and link previews have a summary.

## Contact

Questions or a request to remove your data: open an issue at https://github.com/flisk-sh/analytics/issues.

Last generated: 2026-12-20

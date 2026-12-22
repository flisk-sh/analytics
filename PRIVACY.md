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

Visitors of a site that uses Flisk Analytics get no cookies from it. That is what "cookieless" means here.

Only a person who signs in on analytics.flisk.si, to see the numbers of their own sites, gets cookies:

- `fa_sess`: keeps you signed in, for 7 days
- `fa_state`: protects the sign-in, for 600 seconds
- `fa_next`: the page to open after sign-in, for 600 seconds
- `fa_fresh`: shows a new API key once, for 120 seconds

## Browser storage

On a site that uses Flisk Analytics, the script keeps this in the visitor's browser. These are not cookies:

- `_fa` (`sessionStorage`): a random id for one tab, sent with each count to join the pages of one visit. It goes when the tab closes.
- `_fo` (`sessionStorage`): only after a link from a Flisk page on GitHub, the name of that link. It goes when the tab closes.
- `f_no` (`localStorage`): only if you open a page with `#flisk-ignore`, so that you are not counted. `#flisk-count` removes it.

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

Last updated: 2026-12-22

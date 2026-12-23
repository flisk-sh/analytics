# Privacy

This page says what this app stores and who it talks to. GEL first wrote it from what the code does; it is now kept by hand because the MCP call count is stored in a Durable Object, which GEL's generator does not read.

## What is stored

Everything is stored at Cloudflare, which runs this service.

### Each visit to a site that uses Flisk Analytics

For each page view, custom event, and click on a download or a link to another site, one record in Cloudflare Analytics Engine:

- the site and the page's path, without what follows `?` or `#`
- the time
- where the visit came from: the source, its kind, and the campaign names in the link (`utm_source`, `utm_medium`, `utm_campaign`)
- for a page view that came from another site, the address of that page, without what follows `?` or `#`
- the name and number of the network the request came from, as Cloudflare works them out from the IP address
- country, region and city, as Cloudflare works them out from the IP address
- browser, operating system and kind of device, by name only
- the browser's first language, for a page view
- the page's colour theme
- the name of the event, or the address of the link that was clicked
- the random id of the browser tab (`_fa`, below)
- a visitor code: a hash of a secret, the day, the site, the IP address and the browser's user agent. It is different every day and on every site

The IP address and the full user agent are used to make that code and are not stored in the record. Cloudflare keeps these records for three months. We cannot delete a single one earlier.

Page views are also counted when the browser sends Do Not Track or Global Privacy Control. To not be counted at all, use `#flisk-ignore` (below). A visit that comes from a link on a Flisk page on GitHub is recorded a second time, under that GitHub page.

### Clicks and scrolling

In our database, with no visitor code, tab id or IP address. Nothing is recorded here when the browser sends Do Not Track or Global Privacy Control:

- `clicks`: the site, day, page and place of a click, mobile or desktop, page height and window width, and what was clicked: its kind, label, tag, section, link and event name, or the first 60 characters of plain text. What is typed in a field is never stored. For chat.flisk.si no text, label or link is stored
- `scrolls`: how many views reached each tenth of a page, per site, page, day, and mobile or desktop
- `click_days`: how many of these were stored each day

Rows more than 90 days old are deleted when the first click or scroll of a day is stored.

### People who sign in

- `people`: a GitHub login with the number GitHub gives that account, so that a name that passes to someone else does not pass your data with it. For logins stored before this, the service asks GitHub once which account has the name
- `sites`: each site's domain, the GitHub login of its owner, and when it was added
- `tokens`: for each API key, a hash of it (never the key), its label, the GitHub login of its owner, and when it was made. Removing a key deletes the row
- `owner_marks`: a hash of a secret, the day, the IP address and the browser, with the day and the GitHub login, so that owners are not counted on their own sites. Rows from before yesterday are deleted the next time an owner is marked
- `hidden_visits`: a GitHub login with a country, city, operating system and time, to leave an owner's older visits out of the numbers

Apart from removed API keys and `owner_marks`, the code has no end date for what this section lists.

### Calls to the MCP server

A Cloudflare Durable Object holds a count of MCP tool calls: for each tool, its name and a number. Nothing about the call is stored: no key, login, site, IP address, arguments or result. Calls with GEL's own user agent are not counted. The total is public at /api/count.

## Cookies

Visitors of a site that uses Flisk Analytics get no cookies from it. That is what "cookieless" means here.

Only a person who signs in on analytics.flisk.si, to see the numbers of their own sites, gets cookies:

- `__Host-flisk_analytics`: keeps you signed in, for 7 days
- `__Host-flisk_analytics_state`: protects the sign-in and remembers the page to open after it, for 600 seconds
- `fa_fresh`: shows a new API key once, for 120 seconds

Anyone who asks not to be counted, with "Don't count me", gets one more:

- `fa_ignore`: the beacon from this browser is dropped. On flisk.si and flisk.sh, for 400 days

## Browser storage

On a site that uses Flisk Analytics, the script keeps this in the visitor's browser. These are not cookies:

- `_fa` (`sessionStorage`): a random id for one tab, sent with each count to join the pages of one visit. It goes when the tab closes.
- `_fo` (`sessionStorage`): only after a link from a Flisk page on GitHub, the name of that link. It goes when the tab closes.
- `f_no` (`localStorage`): only if you open a page with `#flisk-ignore`, so that you are not counted. `#flisk-count` removes it.

## Other services

The code calls or loads these hosts:

- analytics.flisk.si (a script: analytics.flisk.si/a.js)
- flisk.sh
- flisk.si (a script: flisk.si/assets/bar.js, and the stylesheet of the typeface Flisk Sans: flisk.si/assets/fonts/flisk-sans.css)
- raw.githubusercontent.com (GitHub), the font files of Flisk Sans

## Fonts

The typefaces, Flisk Sans and the code font JetBrains Mono, load from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address. This applies to the pages of analytics.flisk.si, not to the sites that use the Flisk Analytics script.

## Signing in

Sign-in goes through login.flisk.si, which uses github.com (GitHub). The service also asks api.github.com which account a stored login name belongs to.

## What is public

- Hindi for the public landing page at /hi/ (English stays the default at /).
- The Hindi landing page is public, like the signed-out English one at /.
- The signed-out pages are public: give them a description so search results and link previews have a summary.

## Contact

Questions or a request to remove your data: open an issue at https://github.com/flisk-sh/analytics/issues.

Last updated: 2026-12-22

# Privacy

This page says what this app stores and who it talks to. GEL first wrote it from what the code does; it is now kept by hand because the MCP call count is stored in a Durable Object, which GEL's generator does not read.

## Who this is about

Anyone with a GitHub account can sign in and count visits to a website of their own. So this page is about three kinds of people:

- **Visitors** of a website that uses Flisk Analytics. The person who added that website picked this service and sees its numbers. Ask them about their website, or us about this service.
- **Owners**: people who sign in here.
- **People who use the Flisk CLI** and said yes to sharing one number a week (below).

What an owner can see about visitors: the numbers, and a list of the newest visits, each with its time, page or event, source, the page on another site that it came from, network name, country, city, browser, system and kind of device, and the first six characters of the visitor code (below). For a visitor who looks stuck, the owner sees the pages and buttons of that visitor on one day, in order. Never an IP address or a name. An owner sees only websites they added, and those of a team they are in. Everyone in a team sees the numbers of the team's websites. Flisk runs the service and can read everything that is stored.

The people who run Flisk also see, for Flisk's own sites, the visits of the last 30 days put together by network, city and kind of browser: which pages were opened, what was pressed and for how long. It is probably one person, but it has no name, and we do not try to find out who it is. We use it to find faults and to see what interests people ([ADR 0009](docs/adr/0009-active-visitors-show-bugs-and-leads.md)). It uses only the records listed below. From these visits we also make a public list of faults on Flisk's own sites: the page, the button and how many people, with nothing about any of them ([ADR 0012](docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)).

### If you put Flisk Analytics on your website

- You decide that your visitors are counted, so tell them, for example with a link to this page.
- The script sets no cookies, but it keeps a random id in the browser tab (see Browser storage). Whether you need to ask your visitors first depends on the law where you and they are. We cannot answer that for you.
- An event is stored under the name you give it. Do not put a name, an email address or anything else about a person in an event name or in the address of a page.
- The words on buttons and links that people click are stored, and the first 60 characters of plain text they click. Do not use this on pages that show private things about people.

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
- for a page view, a mark that it may be counted in the public trends (below). It is left out when the browser sends Do Not Track or Global Privacy Control
- the random id of the browser tab (`_fa`, below)
- a visitor code: a hash of a secret, the day, the site, the IP address and the browser's user agent. It is different every day and on every site

The IP address and the full user agent are used to make that code and are not stored in the record. Cloudflare keeps these records for three months. Nobody can delete one earlier, also not when the website is removed here.

For the number of visitors over several days, we count visits to one website from the same network, city and country, with the same browser, system and kind of device, as probably one person. This is an estimate, worked out from the records above. It gives only numbers, for the owner of the website and for the public trends (below), and no list of people ([ADR 0008](docs/adr/0008-a-person-who-comes-back-counts-once.md)).

Page views are also counted when the browser sends Do Not Track or Global Privacy Control. To not be counted at all, use `#flisk-ignore` (below). A visit that comes from a link on a Flisk page on GitHub is recorded a second time, under that GitHub page.

After each new version of this service, our deploy sends a made-up test visit to itself and looks whether it was stored. It says nothing about any person, belongs to no site and is in no number ([ADR 0014](docs/adr/0014-a-deploy-proves-that-a-visit-is-stored.md)).

### Clicks and scrolling

In our database, with no visitor code, tab id or IP address. Nothing is recorded here when the browser sends Do Not Track or Global Privacy Control:

- `clicks`: the site, day, page and place of a click, mobile or desktop, page height and window width, and what was clicked: its kind, label, tag, section, link and event name, or the first 60 characters of plain text. What is typed in a field is never stored. For chat.flisk.si no text, label or link is stored
- `scrolls`: how many views reached each tenth of a page, per site, page, day, and mobile or desktop
- `click_days`: how many of these were stored each day
- `usage_sent`: the day and the domain of each of Flisk's own websites whose summary was sent to Flisk Traces that day, deleted after 7 days

Rows more than 90 days old are deleted when the first click or scroll of a day is stored. When an owner removes a website, up to 5,000 clicks and 5,000 scroll counts are deleted at once, and the rest in the same daily step.

### Topics on Search, Maps and Library

Only on search.flisk.si, maps.flisk.si and library.flisk.si. The page itself turns a search, an opened place or an article into one word from a fixed list, such as "space" or "museum", or into nothing. Only that word comes here. What you typed, the name of the place and the title of the article do not come with it. Nothing is sent or stored when the browser sends Do Not Track or Global Privacy Control:

- `topic_people`: the day, the site, the word, and a code: a hash of a secret, the day, the site, the word, the IP address and the browser's user agent. There is no time, town, country, browser or page with it. The code is another one for each word and each day, so nobody can see that two words belong to one person. The rows of a day are deleted the first time the public list is made after it ends, normally within a few hours
- `topic_days`: how many different people met a word on a day, only from 5 people on. Kept for 90 days

The counts are public in the list for trends.flisk.si ([ADR 0015](docs/adr/0015-topics-from-search-maps-and-library.md)).

### People who sign in

- `people`: a GitHub login with the number GitHub gives that account, so that a name that passes to someone else does not pass your data with it. For logins stored before this, the service asks GitHub once which account has the name
- `sites`: each site's domain, the GitHub login or team id of its owner, when it was added, and the id of the Flisk project it was linked to, if any
- `removed_sites`: the domain of a removed site, the time, and a code made from a secret and the number GitHub gives the owner's account, not their name. Because the visit records stay for three months, nobody else can add that domain for 95 days. The row is deleted by the first click or scroll of a day after 100 days
- `tokens`: for each API key, a hash of it (never the key), its label, the GitHub login of its owner, and when it was made. Removing a key deletes the row
- `owner_marks`: a hash of a secret, the day, the IP address and the browser, with the day and the GitHub login, so that owners are not counted on their own sites. At most 20 a day for one person. Rows from before yesterday are deleted the next time an owner is marked
- `team_people`: for a member of a team, their GitHub login, the team's id and name, and their role, as Flisk Login last said. It is used to leave members' visits to the team's own sites out, and for the team's limits
- `hidden_visits`: a GitHub login with a country, city, operating system and time, to leave an owner's older visits out of the numbers. Only when the owner pressed "Don't count me"; the newest 10 are kept

Daily limits are counted in Cloudflare's cache, under the GitHub login, and that count is gone after a day.

What this section lists stays until you delete it, except where it says something else.

### Delete my data

Press **Your data and limits** in the cabinet, then **Delete my data**. It deletes your sites, their clicks and scrolls (as above), your API keys, and every row with your GitHub login, and it signs you out. A website that you moved to a team stays with the team.

What stays:

- the visit records at Cloudflare, for up to three months. They never had your name on them
- the domains in `removed_sites`, with the code and without your name, for up to 100 days
- backups of the database, which go away by themselves within 30 days

Another browser where you are signed in stays signed in for up to 7 days. If you open the cabinet there, new rows with your GitHub login are made. A site that is removed can still be counted for up to ten minutes. The people who work on Flisk itself cannot delete their account with this button. This deletes only what Flisk Analytics keeps, not what other Flisk services keep.

### Calls to the MCP server

A Cloudflare Durable Object holds a count of MCP tool calls: for each tool, its name and a number. Nothing about the call is stored: no key, login, site, IP address, arguments or result. Calls with GEL's own user agent are not counted. The total is public at /api/count.

### The weekly number of the Flisk CLI

Only from people who said yes when the Flisk CLI asked, or who ran `flisk telemetry on`. It is off until then. Once a week the CLI sends the week and how many projects had a healthy stack on that computer, such as `2026-W52` and `2`. One record in Cloudflare Analytics Engine holds:

- the week
- the number
- the time it arrived

Nothing else is stored: no IP address, network, place, user agent, name, project or id. Cloudflare, which runs this service, sees the IP address while it handles the request. Cloudflare keeps these records for three months. We cannot find or delete the record of one person, because nothing in it says whose it is. `flisk telemetry off` stops it ([ADR 0017](docs/adr/0017-the-cli-sends-one-number-a-week.md)).

The same numbers are added up in our database, and these sums are kept:

- `cli_weeks`: for each week, the healthy stacks of everybody together and how many computers sent a number. Only the people who run Flisk see it ([ADR 0023](docs/adr/0023-the-weekly-totals-of-the-cli-are-kept.md))

### The stage of Flisk's own products

- `stage_days`: for each of Flisk's own websites and each day, its stage, how many people came in the 30 days before and on how many days, and if the site works. These are sums, with nothing about any visitor. They are kept, and only the people who run Flisk see them ([ADR 0026](docs/adr/0026-the-stage-of-each-day-is-kept.md))

### The daily summary in Flisk Traces

For Flisk's own websites only, once a day: the visitors, visits and bounce rate of the last 7 days, and for the home page the number of clicks, how far people scrolled, and the places clicked most (the section, tag, event name and the start of the link's path, never the words). It goes to Flisk Traces, which keeps it for 14 days. Nothing in it is about one visitor ([ADR 0035](docs/adr/0035-visitor-summaries-go-to-traces.md)).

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
- login.flisk.si, which the server asks which teams a signed-in person is in. It gets their GitHub number and name
- flisk.si (a script: flisk.si/assets/bar.js, and the stylesheet of the typeface Flisk Sans: flisk.si/assets/fonts/flisk-sans.css)
- raw.githubusercontent.com (GitHub), the font files of Flisk Sans

## Fonts

The typefaces, Flisk Sans and the code font JetBrains Mono, load from GitHub (raw.githubusercontent.com, with its stylesheet from flisk.si), so GitHub receives your IP address. This applies to the pages of analytics.flisk.si, not to the sites that use the Flisk Analytics script.

## Signing in

Sign-in goes through login.flisk.si, which uses github.com (GitHub). The service also asks api.github.com which account a stored login name belongs to.

## What is public

- On Flisk's own sites only: how many people opened a game in our catalogue, a film that we picked, a product on Ranker, a tool on Flisk Tools, a page of Command Comparer or a course, lab, path or guide on Flisk Learn, over 7 days, for each of the last 30 days and for each hour of the last 2 days, always only from 5 people on ([ADR 0013](docs/adr/0013-the-public-trends-list.md)). It is read by [trends.flisk.si](https://trends.flisk.si). For videos.flisk.si it also says how many people watched a video for ten seconds, with a code in place of the video, from 5 people on over 7 days ([ADR 0020](docs/adr/0020-the-public-list-says-how-many-people-watched-a-video.md)). videos.flisk.si reads that to show the number. It says nothing about who they are or where, it never holds a search, and people whose browser sends Do Not Track or Global Privacy Control are not in it. No other website is in it.
- The hour in which something was last recorded on any of Flisk's own sites, taken together, and the longest quiet time of the last 7 days in hours, at /api/issues. They do not say on which site or page, or by whom. GEL reads it to notice when recording has stopped ([ADR 0012](docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)).
- Hindi for the public landing page at /hi/ (English stays the default at /).
- The Hindi landing page is public, like the signed-out English one at /.
- The signed-out pages are public: give them a description so search results and link previews have a summary.

## Contact

Questions, or a request about your data that the button above does not cover: write to hello@flisk.si, or open an issue at https://github.com/flisk-sh/analytics/issues. An issue is public.

Last updated: 2026-12-30

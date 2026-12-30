# Flisk Analytics

Cookieless web analytics for your websites. Anyone with a GitHub account can sign in; it is free, with daily limits. One Cloudflare Worker, Analytics Engine for events, GitHub login. Built to stay inside the Workers Free plan.

"Cookieless" is about the visitors of a tracked site: the tracker sets no cookie on them. Only an owner who signs in to the cabinet gets cookies ([ADR-0002](docs/adr/0002-visitors-get-no-cookies-owners-do.md), [GLOSSARY.md](GLOSSARY.md), [PRIVACY.md](PRIVACY.md)).

- `public/a.js` is the tracker, and `public/h.js` the part it loads for clicks and scroll ([docs/tracker.md](docs/tracker.md)). This Worker serves both as static assets on `analytics.flisk.si` (and `flisk.sh/a.js`, `/h.js` for older snippets); no other repository holds a copy ([ADR-0001](docs/adr/0001-one-host-serves-the-tracker.md)). One beacon per page per session, no cookie, nothing identifying stored.
- `scripts/install-jekyll.sh` is the one-line Jekyll installer (`curl -fsSL https://flisk.sh/install/jekyll | sh -s -- example.com`). Host it at `flisk.sh/install/jekyll`.
- `src/ingest.js` takes the beacon: drops bots, unknown sites and wrong origins, applies the daily cap, writes one Analytics Engine data point.
- The visitor's browser language (first `Accept-Language` tag, primary subtag only such as `nl`) is stored per pageview and shown in the Visitor languages tab, so you can see which languages to add per site. No schema change: Analytics Engine blobs need no migration, and it counts from the first deploy on.
- Click map (`src/clicks.js`): `a.js` also records every click with its place (x as a share of the page width, y in px), kind (`ctl` for links, buttons and fields, `dead` for anything else) and a short label (a field by its kind only). Batches of up to 20 go to `/e` on pagehide; nothing is sent under Do Not Track or Global Privacy Control. Rows go to the D1 table `clicks` (no visitor id), capped at `CLICKS_PER_DAY` for all sites together. `GET /api/clicks?site=&page=/&dev=mobile|desktop&days=7` (owner only) answers in grow.flisk.si's shape `{page,dev,since,clicks,dead,targets:[{target,kind,n}],cells:[{x,y,n}]}` for `gel click-map`. After pulling this, run `schema.sql` on the remote D1 before deploying.
- Heatmap for agents (`src/heatmap.js`, [docs/heatmap-api.md](docs/heatmap-api.md)): `a.js` also sends each click's page height, viewport width, tag, nearest id (the section, such as `#pricing`), link target and `data-cta` name, the first words of a dead click's text, and once per page view the scroll depth. `GET /api/heatmap?site=&page=/&dev=all&days=30` (or the MCP tool `click_heatmap`) answers with every click, the clicks summed by section and by element, the dead-click spots, scroll depth and short sentences. Run `migrations/0001_heatmap.sql` on the remote D1 once before deploying. What `a.js` sends and why: [docs/tracker.md](docs/tracker.md).
- Endowment counts (`src/endowment.js`): `GET /api/endowment?site=&event=owned&days=30` (owner only, session or key) answers `{site,event,since,days,visitors,endowed}`: daily visitors added up over the days, and how many of them sent at least one custom event with that name. Counts only, no visitor id. It has no "kept" number, because visitors get no cookie and it cannot follow a person from one day to the next; the product counts that from its own store. One cached Analytics Engine query per call, nothing new stored. `gel endowment` reads it with a key (`GEL_ENDOWMENT_TOKEN`).
- A visitor is a hash that changes every day. A total over several days is an estimate that counts a person who comes back once, from their network, place and kind of browser ([ADR-0008](docs/adr/0008-a-person-who-comes-back-counts-once.md)). The sites list, the site view and its lists count it this way; the chart counts per day, and `/api/endowment` adds the days up.
- Do not count yourself: press "Don't count me" in the cabinet once per browser (all `*.flisk.si` sites and flisk.sh, [ADR 0004](docs/adr/0004-dont-count-me-is-a-cookie-the-server-sets.md)). On another domain, open any page of a site with `#flisk-ignore` once (`#flisk-count` undoes it). It is a `localStorage` flag per site and browser, not a cookie.
- Bots: beacons from bot user agents, from clients without a `Mozilla/` user agent or `Accept-Language`, and from server hosting networks are dropped. Visits of scrapers that rent addresses from proxy networks are stored but left out of every chart, list and log ([ADR 0007](docs/adr/0007-scrapers-on-rented-addresses-are-left-out.md)).
- Where visitors come from: `a.js` sends the referrer plus `utm_source` (`us`), `utm_medium` (`um`) and `utm_campaign` (`u`). A page opened from the same site is stored as "Same site" and is in no list of sources or channels, so a visitor counts under the place that sent them and not once more on the second page. Another tracked site is a source, also when it is a subdomain. No referrer and no tag shows as **Unknown** (stored as `Direct / None`), with the pages where those people landed ([ADR 0019](docs/adr/0019-we-ask-people-where-they-came-from.md), `src/source.js`). Records from before December 27, 2026 have second pages under Unknown too; the Arrivals list looks only at the first page, so it is right for them as well. Social apps strip the referrer, so a link tagged `?utm_source=x&utm_medium=social&utm_campaign=launch` is the reliable way. With a `utm_source` it becomes the Source (`x`/`twitter` → X (Twitter), `hn` → Hacker News, `reddit`, `linkedin`, `dev.to`, `toolradar`, `producthunt`; anything else shows as the cleaned value) and `utm_medium` the Channel (`social` → Social, `cta`, `email`, `cpc`/`ppc`/`paid` → Paid, `referral`; with no medium a known social source is Social). With no `utm_source` the referrer decides as before. Values are lowercased, cut at `?` or `#`, reduced to `a-z 0-9 . _ -` and 60 characters. Analytics Engine blobs: the original 16 keep their places; `utm_source` and `utm_medium` are appended as blob17 and blob18 (see `BLOBS` in `src/ingest.js`), so old data points are untouched. blob19 is the network (`AS24940 Hetzner Online GmbH`) and blob20 the page on another site that sent the visit, without query; they are the last two of Analytics Engine's 20 blobs. Both show in the log and as the Networks and Referring pages tabs. A source that bots forge as their referrer (`FAKE_SOURCES` in `src/stats.js`) is left out of every number and list when read; the records stay.
- Search (`GET /api/search?q=&site=`, and the box behind Ctrl K): the newest 50 visits, clicks and events of the last 30 days in which every word is found: network (`AS47898`), place, page, source, browser. Without `site` it looks in all your sites.
- Active visitors (`/visitors`, `GET /api/visitors`, only for `ALLOWED_LOGINS` in a browser): who used the sites the most, trouble they had and signs of a possible customer. In the log, the network opens one visitor and the place everybody from there ([ADR-0009](docs/adr/0009-active-visitors-show-bugs-and-leads.md), 0010 for bugs, 0011 for leads).
- Flisk CLI (`/cli-weeks`, only for `ALLOWED_LOGINS` in a browser): healthy stacks per week, from people who said yes to `flisk telemetry` ([ADR-0017](docs/adr/0017-the-cli-sends-one-number-a-week.md), [ADR-0023](docs/adr/0023-the-weekly-totals-of-the-cli-are-kept.md)).
- Product stages (`/stages` and `GET /api/stages`, only for `ALLOWED_LOGINS`): in which stage every live product is, from discovery to product-market fit, its rank, what it chases next, a chart of all of them, and what climbed or fell in 90 days. The stages come from GEL ([ADR-0030](docs/adr/0030-real-people-prove-a-site-behind-a-bot-check.md), [ADR-0029](docs/adr/0029-a-stage-says-before-it-falls.md), [ADR-0028](docs/adr/0028-every-product-has-a-rank.md), [ADR-0027](docs/adr/0027-product-market-fit-asks-who-comes-back.md), [ADR-0026](docs/adr/0026-the-stage-of-each-day-is-kept.md), [ADR-0025](docs/adr/0025-the-chart-of-stages-is-drawn-from-one-answer.md), [ADR-0024](docs/adr/0024-the-level-of-every-product-is-worked-out-here.md)).
- Trends (`src/trends.js`, `GET /api/trends`): a public list of how many people opened a thing in our own catalogues, from 5 on, for trends.flisk.si ([ADR-0013](docs/adr/0013-the-public-trends-list.md)).
- Issues (`src/issues.js`, at the top of the sites page, a site's page and Active visitors): what went wrong for visitors in 30 days, with the page, the button and how many visits, and what GEL does about it. `GET /api/issues` is the public short form for Flisk's own sites, which GEL reads ([ADR-0018](docs/adr/0018-gel-gets-thirty-days-and-pages-from-one-visit.md), [ADR-0016](docs/adr/0016-issues-cover-thirty-days.md), [ADR-0012](docs/adr/0012-issues-are-shown-first-and-go-to-gel.md)).
- Custom events (`src/events.js`): `<button data-flisk-event="install_copied">` counts a click (the `data-cta` attributes flisk.sh already has work too; once per name per page load; not under Do Not Track or Global Privacy Control), and `window.flisk && window.flisk('key_created')` counts from code, every call (also under Do Not Track and GPC; calls made before the deferred `a.js` loads are lost). An event stores its name and page with the same visit data as a pageview (daily visitor hash, session id, country, region, city, browser, OS, device, theme), but no referrer, UTM values (one exception: the org pages, below), language, value or typed text. Names are lowercase `a-z 0-9 . _ -`, 40 characters. Shown in the Events tab, the activity log and `site_stats` (panel `events`). Each event is one request and one data point, under `DAILY_CAP`. Deploy the Worker before copying `a.js` to the website: an older Worker counts an event as a pageview.
- The two GitHub org pages (`src/org.js`) are sites in the list: `.github (org page)`, and `.github-private (members page)` for what members see. GitHub runs no script of ours, so their views are not counted, only clicks: a link with `utm_medium=org-profile` (public) or `org-members` (members) and a `utm_campaign` that names it is counted on the site it opens and once more here, with the name as the page (`/own-coffee`). A later `window.flisk()` event in the same tab shows as `own-coffee → owned`. To count a new link, tag it; links to GitHub, npm or Discord cannot be counted.
- `src/stats.js` reads the dashboard numbers through the Analytics Engine SQL API and caches every answer.
- The cabinet (`src/ui.js`, `src/css.js`) uses the Ember look: dark warm crimson, after the spacedesign.art "Animated Analytics Dashboard Shell" (@ShadcnStudio). An icon rail with a goal meter, a centred Ask bar (Ctrl K palette that jumps to answers), a crimson hero with a semicircular tick gauge (this period against the previous one), metric cards with bar, step-line and dot-matrix charts, and a live-visits ticker. Who can sign in and how much they can use is below.

## Who can sign in, and the limits

Everyone with a GitHub account, while `OPEN_SIGN_IN` is `"1"` in `wrangler.toml` ([ADR-0006](docs/adr/0006-sign-in-is-open-with-limits.md)). `ALLOWED_LOGINS` are Flisk's own people, who have no personal limits. Without `OPEN_SIGN_IN` only they can sign in. Everyone else gets:

| What | Limit | Variable |
| --- | --- | --- |
| Websites | 3 | `PERSON_SITES` |
| Different websites in three months, removed ones too | 10 | `PERSON_DOMAINS` |
| API keys | 5 | `PERSON_KEYS` |
| Page views, link clicks and events a day, all websites together | 1,000 | `PERSON_EVENTS_PER_DAY` |
| Clicks and scrolls for the heatmap a day | 500 | `PERSON_CLICKS_PER_DAY` |
| Reads of the numbers a day (pages, API and MCP) | 500 | `PERSON_READS_PER_DAY` |

The daily counts start again at 00:00 UTC and are approximate, one count per data centre. A heatmap of a page with many clicks costs a few more reads. A visit over the limit is not counted, and the site it came from never notices. Nobody but Flisk's own people can add a domain of Flisk, except their own app on Ship (`<repo>-<their GitHub name>.app.flisk.si`, `src/claim.js`). A removed website is held for its owner for three months, because its visit records stay that long.

## Free-plan budget

Workers Free is 100,000 requests a day for the whole account, shared with chat, fleet and inference. One counted pageview is one request. Analytics Engine free is 100,000 data points written and 10,000 SQL reads a day; the cache keeps reads far below that. D1 holds the list of sites, the keys and the clicks.

## Run and test

    bun test
    bun scripts/dev.mjs      # http://localhost:8815/dev-login, fake bindings and synthetic numbers; /dev-login?as=ada has limits

## Deploy

Merging to `main` deploys. On the push, [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs the tests (a failing commit is never deployed), applies `schema.sql` (it only creates what is missing) and each new file in `migrations/` once (`scripts/d1-migrate.mjs`, tracked in `d1_migrations`; a new migration must apply to the live database as it is), runs `wrangler deploy` for analytics.flisk.si and flisk.sh/_f/e, and checks that `/health` answers. The database and deploy steps retry up to three times, so a passing Cloudflare error heals itself.

Last, the deploy stores one test record on the live Worker and reads it back (`scripts/store-check.mjs`, [ADR 0014](docs/adr/0014-a-deploy-proves-that-a-visit-is-stored.md)). When it does not arrive, the run is red: visits are probably not being stored. The record belongs to no site and is in no number.

The Cloudflare token (`CLOUDFLARE_API_TOKEN`) is made and replaced by [flisk-sh/secrets](https://github.com/flisk-sh/secrets) (target `analytics`); never make or paste one by hand. `CLOUDFLARE_ACCOUNT_ID` is an organization secret.

The deploy also sets the Worker's secrets (`scripts/worker-secrets.mjs`): random signing secrets when missing, and the stats token that flisk-sh/secrets makes and renews. Only the GitHub OAuth app's id and secret come from outside; GitHub has no API to create one.

## For agents (MCP and skill)

<a href="https://mcps.flisk.si/#flisk-analytics"><img width="380" height="200" src="https://mcps.flisk.si/card/flisk-analytics.svg" alt="Flisk Analytics MCP server"></a>

Make a key at `/tokens`, then:

```bash
claude mcp add --transport http flisk-analytics https://analytics.flisk.si/mcp --header "Authorization: Bearer fa_<key>"
```

Tools: `list_sites`, `add_site`, `install_snippet`, `site_stats`, `stuck_visitors`, `click_heatmap`. Tool calls are counted: a tool name and a total in a Durable Object (`src/counter.js`), nothing about the call, the key or the site; `GET /api/count` answers `{"made": N}`. Past a daily limit the API answers 429 with the code `daily_limit`. The same key works as `Authorization: Bearer` on `/api/sites`, `/api/stats`, `/api/stuck`, `/api/clicks`, `/api/heatmap` and `/api/endowment`. Only a SHA-256 of a key is stored. A ready skill is in `skills/flisk-analytics/`.

## Team websites

A website can belong to a team of [Flisk Login](https://github.com/flisk-sh/login) ([ADR 0033](docs/adr/0033-a-team-can-own-a-website.md)). Members see its numbers; admins also remove it. An admin moves websites on `/team`. It needs the `LOGIN` binding and a key from flisk-sh/secrets that Login accepts.

## License

MIT, see [LICENSE](LICENSE).

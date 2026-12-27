---
name: flisk-analytics
description: Add a website to Flisk Analytics, get the install snippet (Jekyll one-liner, plain script tag, React, Next.js, Worker), read its visitor numbers and read a page's click heatmap as data. Use when the user asks to add analytics to a site, install the Flisk tracker, check traffic, top pages, sources or countries, or asks what to change on a page based on where people click and scroll.
---

# Flisk Analytics

Privacy-first web analytics at https://analytics.flisk.si. No cookies, no stored IPs.

## Connect

The user makes a key at https://analytics.flisk.si/tokens (GitHub sign-in) and runs:

```bash
claude mcp add --transport http flisk-analytics https://analytics.flisk.si/mcp --header "Authorization: Bearer fa_<key>"
```

Never print or store the key anywhere else. If the tools below are missing, ask the user to do this once.

## Tools

- `list_sites`: the user's sites with 30-day visitors.
- `add_site {domain}`: register a bare domain such as `flisk.sh` (a URL is cleaned to the domain). Safe to repeat.
- `install_snippet {site}`: the script tag plus the Jekyll, React (Vite), Next.js and Worker variants, and how to send a custom event.
- `stuck_visitors {site?, days?}`: visitors who look stuck, with named signs and their steps. Ask it first when the question is what is breaking; with no `site` it covers every site.
- `site_stats {site, range, panels}`: `range` is `today`, `7d`, `30d` or `12m`; `panels` picks the top lists (`channels`, `sources`, `campaigns`, `themes`, `pages`, `countries`, `regions`, `cities`, `browsers`, `os`, `devices`, `landings`, `arrivals`). `landings` and `arrivals` show where a bounce rate comes from: visits by first page and by source, with `one` (one page view) and `quiet` (one page view, no link out opened and no event).
- `click_heatmap {site, page, dev, days, limit}`: one page's clicks as data. `sections` and `elements` sum the clicks by section id (`#pricing`) and by element (label, tag, link target, data-cta name); `dead_spots` are clicks on nothing clickable; `scroll.reached` is the share of views that got to each tenth of the page; `summary` says what stands out. `limit: 0` leaves out the raw clicks. Fields: https://github.com/flisk-sh/analytics/blob/main/docs/heatmap-api.md

## Read a heatmap

1. Call `click_heatmap` with `limit: 0` first; ask for raw clicks only when the sums do not answer the question.
2. Name sections and elements by their ids and labels, with click counts and the days, for example: "#pricing: the See pricing link got 5 clicks; 8 clicks in #faq hit nothing clickable, mostly the paragraph Can I run two projects at once".
3. Compare with `scroll`: a section few people reach gets few clicks for that reason, not because it is bad.
4. Below about 30 clicks, say the data is thin before advising a change.

## Tag links so social visits are not "Unknown"

"Unknown" in `sources` and `channels` means that nothing said where the visit came from, not that somebody typed the address. Social apps strip the referrer. Tag every link you post with `?utm_source=<where>&utm_medium=<kind>&utm_campaign=<name>` (for example `?utm_source=x&utm_medium=social&utm_campaign=launch`). `utm_source` shows in the `sources` panel (`x`, `hn`, `reddit`, `linkedin`, `dev.to`, `toolradar`, `producthunt` get their proper names), `utm_medium` in `channels` (`social`, `cta`, `email`, `cpc`/`paid`, `referral`) and `utm_campaign` in `campaigns`. Use lowercase, no spaces.

## Install a site

1. `add_site` with the domain.
2. `install_snippet` for it.
3. Put the snippet in the site's `<head>`. Jekyll: run the one-line installer from the repo root (it writes `_includes/flisk-analytics.html` and adds the include to the layout). Open a PR for the change; do not push to the default branch.
4. After deploy, ask the user to open the page on their phone and call `site_stats` with `range: "today"`. Their own visits in the browser where they are signed in to Flisk Analytics are not counted. Pages cached by a CDN can take hours to show the tag.

## Limits

A person can have 3 websites and 5 keys. Each day 1,000 page views and events are counted and the numbers can be read 500 times. When a tool says that a limit is reached, tell the user what it says and stop: trying again does not help before 00:00 UTC.

## Rules

- Only sites the key's owner added are readable. Do not try other domains.
- Report numbers with their range. Bots are already filtered; do not add caveats about them.

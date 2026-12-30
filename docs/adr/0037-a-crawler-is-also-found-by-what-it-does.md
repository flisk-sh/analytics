# 0037. A crawler is also found by what it does

Status: Accepted (2026-12-30, asked by Kate).

## Why

The only crawlers left out were on networks that a person had added to a list (ADR 0007). A new one counted on every website until somebody noticed it, as the one on AS203020 did (ADR 0036).

## Decision

A crawler is found when, on one day (UTC), from one network and city, desktop Linux pages:

- came from nowhere at least 30 times,
- on at least 3 websites,
- and are at least 9 of 10 of the pages from there.

Its desktop Linux visits that came from nowhere, from that network and city on that day, are left out of every chart, list and log. Records are not changed. The list of networks stays, for crawlers that are smaller than this.

One query finds them, at most once an hour in each data centre. If it fails, the numbers are shown as before. `/api/search` says how many were found in `crawlers`, or `null` when they could not be looked for.

## Considered options

- **Every website on its own.** Rejected: one person who reloads a page often could be taken for a crawler.
- **Find them in the beacon.** Rejected: it sees one visit at a time, and dropping loses a person's visits for good.

## Consequences

- People who share a network and city, use desktop Linux and together type 30 addresses on 3 websites in a day, with hardly any click from page to page, are not counted that day.
- A crawler on one or two websites, or with fewer pages, still counts.
- A new crawler counts for up to an hour.
- Clicks and scroll depth are kept without a network, so they still hold such a crawler.
- A very long query has room for fewer crawlers, the newest first.

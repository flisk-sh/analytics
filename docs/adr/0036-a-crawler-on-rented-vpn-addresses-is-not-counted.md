# 0036. A crawler on HostRoyale's addresses is not counted

Status: Accepted (2026-12-30, asked by Kate).

## Why

On December 29, 2026 one desktop Linux Chrome in Ljubljana opened page after page of videos.flisk.si for more than an hour, on the network `AS203020 Private Customer`, and came from nowhere. AS203020 is HostRoyale, which rents servers and VPN exits. None of Flisk's own jobs runs there.

## Decision

- AS203020 joins `PROXY_NETWORKS` (ADR 0007), by number. So the same three things must hold: that network, desktop Linux, came from nowhere. It counts for every site, and for past visits.
- The click map and scroll depth are kept in D1 without a network, so they cannot be filtered when read. The beacon now drops them for a desktop Linux browser on any listed network.

## Consequences

- A person on desktop Linux who uses a VPN with an exit at HostRoyale and types the address is not counted.
- Such a person's clicks and scrolling are not stored even if a link brought them, because these messages say nothing about where the visit came from.
- Clicks and scroll depth stored before this day still hold the crawler.
- Nothing is blocked: the crawler still gets the pages.

# Where the brief numbers come from

Read on 2026-11-29 with the flisk-analytics `site_stats` tool, site `analytics.flisk.si`, range `30d`:

| Field | Value |
| --- | --- |
| visitors | 66 |
| visits | 150 |
| pageviews | 1201 |
| viewsPerVisit | 8.01 |
| bounceRate | 27 |
| channels (visitors) | Direct 65, Referral 19, Social 1 |

How the six numbers in `brief.json` are derived:

- who: `visitors` = 66.
- why: `viewsPerVisit` = 8.01.
- where: visitors who did not arrive Direct = 19 + 1 = 20.
- when: `visits` / `visitors` = 150 / 66 = 2.27.
- what: the north star, `docs/bench/north-star.json`.
- how: CI ran 122 tests, 0 failed, at commit 8ff1fca: https://github.com/flisk-sh/analytics/actions/runs/46306470246

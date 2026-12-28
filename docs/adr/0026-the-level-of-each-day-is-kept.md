# The level of each day is kept

Status: accepted, December 28, 2026. The owner asked why the levels are not stored in the Cloudflare database we have. Changes
[ADR 0024](0024-the-level-of-every-product-is-worked-out-here.md), which left it out.

The level of today can be worked out again at any time. The level of last month can't: GEL's file only knows how healthy a product is now, and Cloudflare deletes visits
after three months. So nobody could show that a product climbed.

- **One row for a product and a day**, in the D1 table `level_days`: the level, the people and days of 30 days, and if it held up. The rows are kept for good. They are sums, with
  nothing about a visitor.
- **The first request of `/api/issues` each day saves it.** GEL asks that address several times a day. The account has few cron triggers, and
  old clicks are deleted in the same way, with the first click of a day.
- **`/levels` and `GET /api/levels` show what moved** in the last 90 days: which product climbed or fell, from where to where, and when.
- **When the database doesn't answer**, the page still shows the levels of today, without what moved.

## The parts, and where they live

| Part | Where |
| --- | --- |
| Scanner: does it work, what does it lack | Site watch in flisk-sh/gel, every 6 hours |
| Database | Analytics Engine for visits, D1 for the level of each day |
| Backend | `GET /api/levels` in this Worker |
| Frontend | `/levels` in this Worker |

## Cost

$0. About 65 rows written a day, of 100,000 free ones. A view of the page reads the rows of 90 days, about 6,000 of 5 million a day.

## Considered options

- **A repository and a service only for statistics.** Rejected: the visits are here, so it would have to ask this service for all of them, and be deployed and guarded as well.
- **Keep it in GEL's file on GitHub.** Rejected: that is public, and its history too.

## Consequences

- A day on which nobody asks `/api/issues`, or GEL's file is old, has no row. The next row then shows the move, a day late.
- The history starts with the day this goes live.

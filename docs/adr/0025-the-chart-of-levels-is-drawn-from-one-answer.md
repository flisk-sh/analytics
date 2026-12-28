# The chart of levels is drawn from one answer

Status: accepted, December 28, 2026. The owner asked that the chart of all products comes from data, and that each level chases the next one. The
rungs and their names are decided in [GEL ADR 0114](https://github.com/flisk-sh/gel/blob/main/docs/adr/0114-every-product-chases-its-next-level.md). Changes
[ADR 0024](0024-the-level-of-every-product-is-worked-out-here.md).

The chart existed as a picture somebody drew from numbers typed by hand. The numbers were on `/levels`, and two of the colours were not.

- **`GET /api/levels` has everything the chart shows**: the ladder, the two axes, and per product its rung, the rung it chases, what is missing for that one,
  people, days and weeks. `levels()` makes it, and the page, the table and the chart use that answer and nothing else.
- **The rungs come from GEL's file**, with their names and numbers. This repository has no line of its own. To move one, change `lib/ladder.mjs` in GEL. A file
  without a ladder gives no levels.
- **A product hears of one rung at a time**: what is missing for the next one, not for all of them.
- **The chart is an SVG made on the server.** People go to the right on a log scale, because the products are far apart; days with a visitor go up; an empty circle
  does not hold up. A name that would cover another is left out; the point says it, and the table has it.
- **Only Flisk's own people get it**, signed in or with their key. ADR 0024 had no API; an agent that can already read each site's numbers with that key may read this too.

## Cost

$0. No new query: the days were counted already.

## Considered options

- **A chart library in the browser.** Rejected: a script to load for circles and lines.
- **A picture made every night.** Rejected: it would be stored somewhere, and the numbers are private.

## Consequences

- GEL has to publish the ladder before this can show anything. Until then the page says that it could not load.
- What was "near gold" is the rung gold candidate, and an experiment with fewer than 5 people is a hypothesis.

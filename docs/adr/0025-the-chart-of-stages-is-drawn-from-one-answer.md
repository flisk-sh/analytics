# The chart of stages is drawn from one answer

Status: accepted, December 28, 2026. The owner asked that the chart of all products comes from data, and that each stage chases the next one. The
stages and their names are decided in [GEL ADR 0114](https://github.com/flisk-sh/gel/blob/main/docs/adr/0114-every-product-chases-its-next-stage.md). Changes
[ADR 0024](0024-the-level-of-every-product-is-worked-out-here.md).

The chart existed as a picture somebody drew from numbers typed by hand. The numbers were on the page `/levels`, and two of the colours were not.

- **`GET /api/stages` has everything the chart shows**: the stages, the two axes, and per product its stage, the one it chases, what is missing for that one,
  people, days and weeks. `productStages()` makes it, and the page, the table and the chart use that answer and nothing else.
- **The stages come from GEL's file**, with their names and numbers. This repository has no line of its own. To move one, change `lib/stages.mjs` in GEL. A file
  without them shows none.
- **A product hears of one stage at a time**: what is missing for the next one, not for all of them.
- **The chart is an SVG made on the server.** People go to the right on a log scale, because the products are far apart; days with a visitor go up; an empty circle
  does not hold up. A name that would cover another is left out; the point says it, and the table has it.
- **Only Flisk's own people get it**, signed in or with their key. ADR 0024 had no API; an agent that can already read each site's numbers with that key may read this too.

## Cost

$0. No new query: the days were counted already.

## Considered options

- **A chart library in the browser.** Rejected: a script to load for circles and lines.
- **A picture made every night.** Rejected: it would be stored somewhere, and the numbers are private.

## Consequences

- GEL has to publish the stages before this can show anything. Until then the page says that it could not load.
- The words of ADR 0024 change to those of product managers: gold is product-market fit, "near gold" is traction, silver is introduction, an experiment is validation,
  or discovery with fewer than 5 people. `/levels` leads to `/stages`.

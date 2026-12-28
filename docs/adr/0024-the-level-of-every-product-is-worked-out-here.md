# The level of every product is worked out here

Status: accepted, December 28, 2026. The names of the levels and the API changed the same day: [ADR 0025](0025-the-chart-of-levels-is-drawn-from-one-answer.md). The owner asked which products are gold and which are not, and accepted the levels in
[GEL ADR 0102](https://github.com/flisk-sh/gel/blob/main/docs/adr/0102-a-level-is-earned-and-a-mistake-seen-twice-becomes-a-rule.md).

A level needs who uses a product and whether it holds up. Visitor numbers are private, so they can't go to GEL, which is public. So the public
half comes here.

- **`/levels` shows every live product** as gold, silver or experiment, with what is missing for the next level. Only Flisk's own people see it,
  in a browser. There is no API for it.
- **GEL publishes whether each product holds up**, every 6 hours, in
  [`site-health.json`](https://github.com/flisk-sh/gel/blob/site-watch/site-health.json). The page reads that file and nothing else from outside.
- **Visitors are counted as everywhere here** ([ADR 0008](0008-a-person-who-comes-back-counts-once.md)), in whole days up to midnight UTC, pageviews only.
- **A level falls after 14 days below its line.** Nothing is stored for that: the numbers of two weeks ago are counted again, and GEL's file keeps the
  last day a product held up.
- **A product whose visitors nobody counts is an experiment.** Not proven is not the same as bad, and the page says why.
- **An experiment shows its last day**, `ends` in GEL's file ([GEL ADR 0109](https://github.com/flisk-sh/gel/blob/main/docs/adr/0109-an-experiment-has-an-end-date.md)). After that day the
  page asks "keep it or retire it?". Nothing is taken down by itself. Until GEL writes the day, the page shows none.
- **Who finished is counted from links, buttons and pages that are stored already.** GEL's file says per product which ones
  ([GEL ADR 0110](https://github.com/flisk-sh/gel/blob/main/docs/adr/0110-a-product-says-when-somebody-is-finished.md)). Gold needs somebody who finished in each of the four
  weeks. A product that names none stays silver at most, and who has the people and the health already is "near gold".

## Cost

$0. Sixteen queries for all sites together, at most once an hour in each data centre, of 10,000 free ones a day.

## Considered options

- **GEL works it out and publishes the list.** Rejected: its files and run logs are public.
- **Store the level every night.** Not now: it needs a timer and a table, and everything can be counted again for three months back. Changed by [ADR 0026](0026-the-level-of-each-day-is-kept.md).

## Consequences

- When GEL's file is missing or older than two days, the page says so and shows no levels, because they could be wrong.
- Robots that look like people count until they are left out (ADR 0007). The rule "on 8 different days" keeps a single flood from making a product silver.

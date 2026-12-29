# A bounce rate is compared before a site is changed again

Status: accepted, December 29, 2026. Kate asked why work on the bounce rate goes on and does not seem to help. Follows ADR 0021 and ADR 0022.

## What we found

1. **All changes of ADR 0021 went live in one hour.** On December 27, between 14:52 and 14:58 UTC, Games, Websites, flisk.sh, flisk.si and Ranker (home page and
   product pages) changed. Chat got a new home page at 17:25, and the Games home page changed again the day after.
2. **Two days cannot show a result.** The ten sites have about 1,600 visits a month, so about 107 in two days. The rate of 107 visits is off by up to 6 points
   either way by chance alone. The goal is 5 points. After 14 days (about 750 visits) it is off by about 2.4.
3. **One site moves by itself.** Chat's weekly reading since November 24 was 72, 58, 81, 73 and 80%. The last one is 54 visits. Two such weeks can
   differ by 16 points with nothing changed.
4. **Analytics never compared the bounce rate.** Visitors, visits and page views had the period before next to them. The bounce rate had none: the code left it
   empty. So nobody could see whether a change worked, and the next change was a guess.

## Decision

1. **Analytics compares the bounce rate with the period before**, and says whether the difference is more than chance (95%). It is the first insight of a site's
   page, and `bounceChange` in the API and in the MCP tool `site_stats`: `points`, `margin`, and a `verdict` of `lower`, `higher` or `unclear`. With fewer than
   30 visits in either period, or when bots filled one of them, it says nothing.
2. **A site is not changed again for its bounce rate while the verdict is `unclear`.** The changes of December 27 are read on January 10 and January 26, 2027, as
   ADR 0021 says. A bug is fixed at once, and is not called a bounce change.
3. **The next change starts from the click map**, not from an idea: what people press, the clicks that hit nothing, and how far they scroll, on phone and
   desktop apart. The site's ADR names those numbers.

## Considered options

- **Go on changing the pages every day.** Rejected: with several changes in the same days, no number can say which one helped.
- **Count a bounce in another way.** Rejected in ADR 0022, and still.
- **Show only an arrow, as for visitors.** Rejected: an arrow on 54 visits is what sends people to the next change.

## Consequences

- Two more reads of Analytics Engine for each site page that is opened and not in the cache.
- The test is a simple one: it treats visits as independent and compares whatever the two periods hold. A Hacker News day in one of them still has to be read in
  Arrivals.
- The insight takes the place of another when a site has more than three.

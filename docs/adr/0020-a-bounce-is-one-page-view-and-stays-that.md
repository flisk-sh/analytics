# A bounce is one page view, and stays that

Status: accepted, December 27, 2026. Waits for the owner.

The owner wants a lower bounce rate on Flisk's sites (ADR 0021). A bounce rate falls in two ways: people stay, or we count differently. This record keeps
the two apart, and adds what was missing to see why people leave.

## What we found

Our own numbers, 30 days to December 27, 2026.

1. **A bounce is a visit with one page view, whatever else happened.** On websites.flisk.si the whole site is one page, a list of links. Of the 96 most
   recent visitors who saw one page, 17 opened something from the list. That is what the list is for, and we call it a bounce.
2. **Some bounces are robots.** From December 21 to 24, 279 of the 292 visits to tools.flisk.si were Chrome on Linux, with no source and one page view each,
   from home connections. On videos.flisk.si, 86 visits on December 23 had a bounce rate of 100%. Most opened `/watch` without a video, which no link does.
3. **We showed one number for a whole site.** It did not say on which page or from which source people leave, so nobody could tell where to begin.
4. **Some moves inside a site are not seen.** The tracker counts a new path. Inference opens its sections with `?section=` and Websites filters with
   `?kind=`, so a person who uses them still has one page view.

## Decision

1. **The bounce rate keeps its meaning.** It is the share of visits with one page view. We do not make it look better with a new definition.
2. **Next to it stands a second number, the quiet visits**: one page view, and no click on a link out and no event either. It comes from
   records that we have already, so it also covers the past.
3. **Two new lists**: First pages and Arrivals (the source of the first page). Each row says how many visits began there and how many left, as
   "44 of 50 left". A count and not a percentage, because "100%" of two visits says nothing.
4. **Two new insights**: the first page that loses the most visits, from 20 visits on, and how many bounces did open a link or send an event.
5. **The two floods are left out** in `FLOODS`, only desktop Linux with no source in those hours. The records stay.

`a.js` and `h.js` do not change. Nothing new is stored about a visitor.

## What this does to the numbers

Point 5 changes the bounce rate of tools.flisk.si and videos.flisk.si, and nobody stayed longer because of it. So neither is one of the ten
sites in ADR 0021. No other site's bounce rate changes.

## Considered options

- **Call a visit engaged after ten seconds, as Google Analytics does.** Rejected as the bounce rate: every site would look better on the day of the change, and
  the goal would be reached with no work.
- **Send how long a page was in view.** Later, if the lists do not explain enough. It is the best way to tell a reader from somebody who left at once, and
  the only way on Games, where people play inside a frame. But it is a new record for each visit, so it needs its own decision and a line in `PRIVACY.md`.
- **Count a change of the query as a page view.** Rejected: a search box that writes `?q=` on each letter would count each letter. A section that is a page
  should have its own path.

## Consequences

- One more read of Analytics Engine for each site page that is opened and not in the cache.
- A quiet visit can still be a good one: somebody read the page to the end. The word is explained in `GLOSSARY.md`.
- A plain button without `data-flisk-event` or `data-cta` is not seen here. Sites have to tag the button that matters. An event can also be sent by code, with no press.
- If Analytics Engine refuses the new query, the two lists are empty and the rest of the page works.

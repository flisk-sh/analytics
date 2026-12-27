# The public list says how many people watched a video

Status: accepted, December 27, 2026. Adds to [ADR 0013](0013-the-public-trends-list.md). Asked for by
[flisk-sh/videos ADR 0024](https://github.com/flisk-sh/videos/blob/main/docs/adr/0024-counting-views-across-sources.md).

A page view of a video is not a watched video: on videos.flisk.si a resting pointer opens pages, and robots open many. The site now sends the event
`play` after ten seconds of watching. It wants to show "12 people this week" on a card, so `GET /api/trends` has one more list, `plays`:
`{ site, id, people }`, for 7 days.

- **Only the event `play`, only on videos.flisk.si, only watch pages.** A search page has another shape.
- **The id is a code** (`codeOf`), for every source. Anybody can open a PeerTube or Internet Archive video by its address, so an id could be a text
  that somebody wrote. Videos makes the codes of the videos it lists; nobody else can read a name out of one.
- **From 5 people on**, without the scrapers (ADR 0007) and hidden owner visits, as everywhere here (ADR 0008).
- **Nobody who asked to be left alone.** A `play` event now gets the same mark as a page view (`double2`), only when neither Do Not Track nor Global
  Privacy Control was sent. No new field is stored.
- `play` and `hover_open` are sent by code, so they are no button that somebody pressed (ADR 0012).

## Considered options

- **Put plays into `items`.** Rejected: trends.flisk.si reads `items` as page views, and two meanings in one list mix them up.
- **A counter in Videos.** Rejected: a second store, and no rules for robots and for people who asked not to be counted.

## Consequences

- One more read an hour.
- The list stays empty until 5 people watched the same video within 7 days.

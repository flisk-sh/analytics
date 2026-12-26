# The public trends list has things of our own catalogues, from five people on

Status: accepted, December 26, 2026. Follows [flisk-sh/trends ADR 0001 and 0002](https://github.com/flisk-sh/trends/tree/main/docs/adr).

trends.flisk.si shows what people are into on Flisk's sites. The numbers are here, and our records also hold things that must never be public, such as
the words somebody searched for on videos.flisk.si. On December 25 such words were public for a few hours (ADR 0012, correction).

`GET /api/trends` gives, for 7 days: `{ site, kind, id, people }` for a thing, and `{ site, kind, people }` for a site.

`byHour` (2 days) and `byDay` (30 days) have the same for each hour and each day, so that a chart can show when. An `id` of `''` is the whole site.

- **Only exact shapes of address are read, first two of them**: `/play/<id>` on games.flisk.si and `/watch/vimeo/<title>/<id>` on videos.flisk.si. Only the id is
  given, never the address. A search page has another shape, so it cannot get in. Videos from other sources are left out, because anybody can open any of them.
- **From 5 people on**, counted as everywhere here (ADR 0008), without the scrapers (ADR 0007) and the visits an owner hides.
- **Nobody who asked to be left alone.** We count page views of people who send Do Not Track or Global Privacy Control for the owner of a site. For
  something public that is not right. Each page view gets a second number (`double2`), which is `1` only when neither was sent, and the list reads only those.
- **No key.** It holds nothing that a key would protect. Six reads an hour at most.

- **Five people for each hour, too.** An hour with four people is not in the list, and nothing says that there was one. So most hours are missing, and a chart has gaps.

**Correction, December 26, 2026.** The mark was first a 21st text field. Analytics Engine takes 20, so from 01:05 UTC until the fix no visit, event or click on any site was recorded, and
those are lost. The tests used a stand-in that took any number of fields. It now refuses what Analytics Engine refuses.

**Four more sites, December 26, 2026.** Ranker, Flisk Tools, Command Comparer and Flisk Learn are in the list too. Their addresses can hold the name
of a person who owns a repository, or any text that somebody puts after the slash, so the list has a code (`codeOf`) in place of the id. Trends makes the
same codes from our catalogues; nobody else can read a name out of it or write one into it. All sites are read together, in six reads.

**Voto is not in it.** Its launch day is sealed: no count, rank or other moving sign may show before the day ends. Visits to a launch are such a sign.

## Considered options

- **Leave Do Not Track visits in, because the list names nobody.** Rejected: they asked, and the list is not for the owner of the site.
- **Give trends.flisk.si a key to read visits.** Rejected: a new right to read everything, for a few numbers.
- **Clean the addresses, as for issues.** Rejected: that is what failed. Only a known shape gets in.

## Consequences

- The list is empty until enough people came after this was deployed, because older visits have no mark.
- A new kind of thing needs a line in `SHAPES` and a look at what its address can hold.

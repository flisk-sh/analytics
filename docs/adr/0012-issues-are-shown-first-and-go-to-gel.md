# Issues are shown first, and GEL gets them

Status: accepted, December 25, 2026. Adds to [ADR 0010](0010-silent-visitors-find-our-bugs.md).

The insights spoke about traffic, and trouble was hidden inside a list of visitors, where nearly every active one was marked. We read the steps
of the six most active visitors:

- San Mateo pressed "Start free" on the quickstart page of flisk.sh five times. The button opened the same page. That was a real fault; it is
  fixed on the site now.
- Frankfurt "opened the home page 15 times" on videos.flisk.si. They were searching for films. Guangzhou "opened many pages": games. Neither
  had a problem.
- Early in December about one page view in ten was counted twice by an old tracker, which made more false signs.

So analytics now shows **Issues**: problems, not people. Each says the page, the button, how many people and when, and says
what GEL does about it. It is the first thing on the sites page, on a site's page and on Active visitors. The kinds, strongest first: something
failed; a button leads nowhere (the same page opens within three seconds); pressed again and again; a page opened again and again; people
looked for help (from two people on).

A page counted twice within two seconds is taken once. The home page is no sign, and many pages or one look at the FAQ no longer marks a visitor.

**GEL fixes them by itself.** It reads `GET /api/issues` every hour, and its fixer knows from a guide how to fix each kind
([flisk-sh/gel ADR 0064](https://github.com/flisk-sh/gel/blob/main/docs/adr/0064-gel-fixes-what-visitors-run-into.md)). The card shows how far it is: on its list, fixing with a link to the pull request, fixed,
checked, or your choice. Nobody copies anything. A button to copy a request stays only for a site that is not Flisk's, which GEL cannot change. Each issue has an
id that stays the same, so a fix can name it. That address is public,
so it needs no key. It has only Flisk's own sites, and only id, site, kind, button, page, people, times and the last time. A part of a path that
is not plain words becomes `*`, because an address can hold a name or a private link.

**Correction, December 26, 2026.** For under four hours on December 25 the public list showed words that one visitor had searched for on videos.flisk.si, because
they are plain words in the page's address. Search pages are now no issue and never public, and an issue about a page alone is public only from three
people on. A list of allowed shapes does not protect what a person typed; ask first whether the part can hold it.

**Correction, December 26, 2026.** "A button leads nowhere" now needs the page to open in the same tab as the press. A visitor with two tabs open could
make a working button look broken: the steps of both tabs were one list. The tab's code was stored already; it is read here and never shown.

**Addition, December 26, 2026: the same answer says when something was last stored.** That day nothing was recorded from 01:05 UTC for about 11 hours. Every page and
`/health` answered 200, so no check saw it. `GET /api/issues` now has `lastStored`: the hour of the newest visit, click or event over all of Flisk's own sites together, or `null` when the
last 7 days have none. `quietHours` is the longest time between two of them in those days, so that a quiet week is told from a stop. GEL reads this answer every hour already and
decides how old is too old
([flisk-sh/gel ADR 0070](https://github.com/flisk-sh/gel/blob/main/docs/adr/0070-gel-notices-when-analytics-stores-nothing.md)).

- They cost no read and no request: both come from the rows of the query behind the issues, kept for an hour. So the answer can be up to two hours behind.
- Only hours, with no site or page: a time to the second would show when one person was here.
- `/health` does not say it. The deploy asks it at once after a release, when no visit has come yet, and each call would cost one of the 10,000 reads a day.

## Considered options

- **Give GEL a key or a signed token.** Rejected: a new right to read visits, for facts that can be public.
- **A model that writes the insights.** Rejected: it costs money for each view and can invent a cause. The rules name what happened; the agent that
  fixes it looks for the cause.
- **A request to copy for every issue.** That was the first version. Rejected: the owner had to carry it to an agent.
- **Ask GitHub for the status through our Worker.** Rejected: the page reads GEL's public file itself, which costs no Worker request.

## Consequences

- An issue stays until it is seven days old, also when it was fixed. The status then says so.
- Only buttons with an event are seen (`data-flisk-event`, `data-cta`).
- Anybody can see which buttons of Flisk's sites have a fault, and can make a false one by pressing. The words in the list are ours, so nobody can
  put text for an agent in it.

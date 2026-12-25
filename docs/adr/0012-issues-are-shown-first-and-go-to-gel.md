# Issues are shown first, and GEL gets them

Status: accepted, December 25, 2026. Adds to [ADR 0010](0010-silent-visitors-find-our-bugs.md).

The insights spoke about traffic, and trouble was hidden inside a list of visitors, where nearly every active one was marked. We read the steps
of the six most active visitors:

- San Mateo pressed "Start free" on the quickstart page of flisk.sh five times. The button opened the same page. That was a real fault; it is
  fixed on the site now.
- Frankfurt "opened the home page 15 times" on videos.flisk.si. They were searching for films. Guangzhou "opened many pages": games. Neither
  had a problem.
- Early in December about one page view in ten was counted twice by an old tracker, which made more false signs.

So analytics now shows **Issues**: problems, not people. Each says the page, the button, how many people and when, and has a button that copies a
request to fix it. It is the first thing on the sites page, on a site's page and on Active visitors. The kinds, strongest first: something
failed; a button leads nowhere (the same page opens within three seconds); pressed again and again; a page opened again and again; people
looked for help (from two people on).

A page counted twice within two seconds is taken once. The home page is no sign, and many pages or one look at the FAQ no longer marks a visitor.

**GEL** reads `GET /api/issues` and gives the first three kinds to the task that fixes red repositories (flisk-sh/gel ADR 0064). That address is public,
so it needs no key. It has only Flisk's own sites, and only site, kind, button, page, people, times and the last time. A part of a path that
is not plain words becomes `*`, because an address can hold a name or a private link.

## Considered options

- **Give GEL a key or a signed token.** Rejected: a new right to read visits, for facts that can be public.
- **A model that writes the insights.** Rejected: it costs money for each view and can invent a cause. The rules name what happened; the agent that
  fixes it looks for the cause.
- **Give GEL the weak kinds too.** Rejected: "people looked for help" is a question about the text, and an agent would change pages for nothing.

## Consequences

- An issue stays until it is seven days old, also when it was fixed. The request to fix says to check the live site first.
- Only buttons with an event are seen (`data-flisk-event`, `data-cta`).
- Anybody can see which buttons of Flisk's sites have a fault, and can make a false one by pressing. The words in the list are ours, so nobody can
  put text for an agent in it.

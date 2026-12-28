# Product-market fit asks who comes back

Status: accepted, December 28, 2026. Follows [ADR 0025](0025-the-chart-of-stages-is-drawn-from-one-answer.md) and
[GEL ADR 0114](https://github.com/flisk-sh/gel/blob/main/docs/adr/0114-every-product-chases-its-next-stage.md).

Product-market fit is a word that investors know. They expect that people come back, and until now the stage only asked for people every week who finish something. New people every week, of
whom nobody returns, would have passed.

- **A stage can ask for `returning`**, a share in percent. GEL's file says how many; without it nothing changes.
- **It counts in four weeks, among the people whose first visit there was at least a week before the end**: how many were seen again a week or more after it. Somebody who came for the first time
  yesterday had no time to come back and is not counted.
- **Nothing new is stored, and nobody is followed.** The visitor code still changes every day. "The same person" is the same network, place and kind of browser, as in
  [ADR 0008](0008-a-person-who-comes-back-counts-once.md), and it stays an estimate in one sum per site.
- **It falls like the rest**: two weeks ago counts too.

## Cost

$0. Two queries more for all sites together, at most once an hour in each data centre.

## Consequences

- **"Not known" until December 31, 2026, and rough until about January 25, 2027.** Networks are stored since December 23, 2026. A visit without one can't be recognised later, so it is left out, and a
  share of 0% always means that nobody came back, never that we could not see it. A product can't get the stage without a known share.
- Many people behind one large network count as one group that comes back, so for a busy site the share can be too high.
- When the query fails, the page shows the other numbers and says "not known".

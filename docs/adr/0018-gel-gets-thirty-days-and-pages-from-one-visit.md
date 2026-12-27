# GEL gets 30 days of issues, and a page from one visit

Status: accepted by the owner, December 27, 2026. Changes [ADR 0016](0016-issues-cover-thirty-days.md) and [ADR 0012](0012-issues-are-shown-first-and-go-to-gel.md).

The card covered 30 days and GEL's public list 7. The owner saw four issues, each with "GEL looks if it happens again" or "Only a sign", and asked why
GEL does not fix them. We looked at each one on the live sites:

| Issue | What it was |
| --- | --- |
| "Start free" on the quickstart of flisk.sh, December 19 | a real fault, repaired by hand on December 21: the button goes to `#install` now |
| the quickstart, opened again and again | the same visit as that button |
| the FAQ, opened again and again | the same visit, minutes earlier |
| `/watch` of videos.flisk.si, December 22 | a false alarm: every film had this one address until December 25 |

So nothing was broken any more, and nothing said so. GEL had never looked, because the button was older than 7 days.

- **GEL's list has the same 30 days as the card.** GEL looks once at a button problem, however old. The card then says "it works now", or has the link to the fix.
- **Pages opened around a broken button are part of that problem.** When one visitor met a button problem, a page they opened again and again within a quarter of
  an hour of it is no issue of its own. One fault is one line.
- **A page alone goes to GEL after three visits within a week, or after one visit that opened it 7 times or more.** Before, one visit was never enough, and a site with few visitors
  never gets three. GEL's list is public, so one visit counts only within these limits, which the owner agreed to: three different people opened that page on one day, so its
  address is nobody's own; the address has only plain words; it is no search page; and the list says the day, not the time or a number.
- **What is older than 7 days is public without a time and a number.** The list then has only the site, the kind, the button or page, and the day. The numbers of a newer issue are
  those of the last 7 days, as before. So nothing that points to one person stays public longer than it did.
- **"Times" of such a page is how often it was opened.** It counted from the fourth opening on, so four openings read "1 time".
- **`quietHours` and `lastStored` stay about 7 days.** GEL's alarm for a silent store grows with the longest quiet time, and a quiet night weeks ago would make it slower.
- The card asks the same function as the public list (`goesToGel` in `src/issues.js`), so it can't promise a look that never comes.

## Considered options

- **Hide what is older than 7 days.** Rejected: the owner asked for 30 days.
- **Every page from one visit on.** Rejected: four openings of a page are often no trouble, and the address can be something that only this person has.
- **Write "fixed" by hand next to an old issue.** Rejected: a look by GEL proves it, a note does not.

## Consequences

- An issue that was fixed stays on the card until it is 30 days old, with its state.
- The public list shows a button problem for 30 days instead of 7, after the first week only with the page, the button and the day. Nothing new is stored.
- One more Analytics Engine read, only when there is such a page. GEL lets a page rest for 14 days after a look (flisk-sh/gel ADR 0078).
- `PRIVACY.md` stays true: the public list has the page, the button and how many people, with nothing about any of them.

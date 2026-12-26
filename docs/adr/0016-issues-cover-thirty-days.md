# The Issues card covers 30 days, and no issue is lost on a busy week

Status: accepted, December 26, 2026. Changes [ADR 0012](0012-issues-are-shown-first-and-go-to-gel.md).

The owner expected 30 days on the Issues card, like the other lists beside it. It showed 7, fixed in the code. The list was also made from the
newest 5,000 records of all sites together. On December 26 the "Start free" issue left the public list about three hours before it was 7 days old, so
a busy week was most likely longer than 5,000 records, and GEL could miss an issue.

- **The query looks for the problems.** Analytics Engine first finds the visitors who can have one: the same page four times, a button three times, a
  button and its page twice, an event that failed, a look at the help. Only their steps are read (`src/issue-list.js`), and the rules of
  `src/issues.js` decide as before. How many other visitors came makes no difference. If there are still too many, the card says "newest visits only".
- **The card has 30 days.** What was not seen for more than 7 days stands under its own heading and says "GEL looks if it happens again".
- **GEL's public list stays at 7 days.** An issue about a page alone is public from three people on. Over 30 days one person who comes back can look
  like three more easily, and that promise would be weaker.
- **The card counts visits, not people.** The visitor code is new every day, so somebody who came back on three days counts three times. The card said
  "persons", which was not true.

## Considered options

- **Recognise who comes back by network, place and kind of browser**, as the totals do ([ADR 0008](0008-a-person-who-comes-back-counts-once.md)). Rejected: our
  privacy notes describe that only for Flisk's own sites and for what the people who run Flisk see. The card is there for every website, and the shared privacy page
  says that the code is different every day.
- **Read 30 days in the old way.** Rejected: the newest 5,000 records are about a week, so the card would say 30 days and show 7.
- **Keep found issues in the database.** Rejected: a second store of what visitors did, with its own time to delete, and D1's rows are shared by all Flisk services.
- **Ask GEL to fix what is 30 days old.** Not now, for the reason above. Most of it was changed since.

## Consequences

- Nothing new is stored and nothing is kept longer: Cloudflare keeps the visit records for three months already.
- No rows of D1 are read for the visits. One card costs at most 7 of the 10,000 free Analytics Engine reads a day, and the answer is kept for half an hour. The public list costs at most 8, once an hour.
- Who opened a page once before midnight UTC and pressed a button that leads nowhere just after it is not found: the visitor code changed in between.
- "Visitors who may be stuck" still reads 7 days and the newest 5,000 records, and says when that is not all.

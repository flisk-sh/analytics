# Five points less bounce on ten sites

Status: accepted, December 27, 2026. The owner reviewed the scores and said to go live and start.

The owner's goal: lower the bounce rate by 5 points (91% becomes 86%) on every site, ten sites first. ADR 0022 says what a bounce is.

## The ten sites

30 days to December 27, 2026, 14:20 UTC, without the owner's own visits.

| Site | Visits | Bounce rate | Goal |
| --- | --- | --- | --- |
| flisk.sh | 320 | 84% | 79% |
| websites.flisk.si | 312 | 90% | 85% |
| ranker.flisk.si | 259 | 91% | 86% |
| games.flisk.si | 245 | 88% | 83% |
| chat.flisk.si | 139 | 74% | 69% |
| flisk.si | 126 | 94% | 89% |
| search.flisk.si | 62 | 81% | 76% |
| roadmap.flisk.si | 55 | 84% | 79% |
| pages.flisk.si | 47 | 85% | 80% |
| inference.flisk.si | 35 | 94% | 89% |
| **All ten** | **1,600** | **87%** | **82%** |

Left out: tools and videos (mostly robots, ADR 0022), and helpdock (100%, but it only says that it rests until January 1, 2027).

## Rules

1. **No page that is there only to be counted.** We do not put a page between a person and what they want, split an article, or open pages by themselves.
2. **One change for each site at a time**, in its own pull request, with a short ADR in that site's repository: what we saw, what we changed, the number before.
3. **Compare the same sources.** Hacker News sent 129 visitors to Websites and 86 to Ranker. Such readers leave more often, so a month without them looks
   better by itself. The Arrivals list shows each source apart.
4. **A change that only alters the counting is not progress** and is named as such, as for Search below.

## What we change, scored

Impact, confidence and ease, each from 1 to 10. These are estimates.

| # | Site | What we saw | Change | I | C | E | Total |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | games | The game page is where most people land. In Ruhrside, 46 of 53 views got past the first tenth of the page and 16 past the second. "Up next" lists every other game in the order of the catalog. | Games of the same kind first, and on a phone right below the player | 7 | 7 | 8 | 392 |
| 2 | ranker | On the home page 26 of 171 views got past the first tenth. A title, three totals and two rows of filters come before the first product. | The first products on the first screen, totals and filters after them | 8 | 6 | 7 | 336 |
| 3 | websites | The site has one page. Kinds such as Games or 3D are filters, so there is nothing to go on to and nothing for a search engine to find. | A page for each kind. A site's own link still opens the site | 8 | 7 | 6 | 336 |
| 4 | ranker | Most people land on one product, from Hacker News. The alternatives are the last card of the page. | "Compare with" and three alternatives right below the title | 7 | 6 | 8 | 336 |
| 5 | inference | Keys, integrations and use cases open with `?section=`, so nobody can be seen to go on. | A path for each section. Partly a counting change | 5 | 8 | 6 | 240 |
| 6 | flisk.sh | 276 of 326 visitors opened the home page and 15 the next most opened one. Half of the 56 measured views got past the first tenth. The choice "Pick where you are starting from" is the fifth block. | That choice right below the first screen | 6 | 5 | 7 | 210 |
| 7 | flisk.si | The page sends people to other Flisk sites on purpose, so a good visit is a bounce. The Ask AI and Search buttons are not tagged. | Tag both buttons, and judge this site by quiet visits as well | 4 | 6 | 8 | 192 |
| 8 | pages | People land on somebody's page from GitHub. The corner bar has no way to more pages. | "More from this author" in the bar | 5 | 5 | 6 | 150 |
| 9 | search | The small search bar on Maps (`/embed`) counts as a visit to Search: 14 of 49 visitors. | Do not count it. A counting change, not progress | 2 | 9 | 8 | 144 |
| 10 | chat | Already the lowest. An answer appears on the same page, so a good visit can be a bounce. | Send an event for the first message, then look again | 3 | 6 | 7 | 126 |
| 11 | roadmap | No cause found. People open many different pages, each a few times. | Read First pages for two weeks before changing anything | 3 | 3 | 9 | 81 |

The order is the order of work. Numbers 5, 7, 9 and 10 make us see better more than they make people stay. The work that can move the goal is 1, 2, 3, 4, 6 and 8.

## How we know that it worked

- **The ten together are the test.** To tell 87% from 82% with some certainty takes about 800 visits before and 800 after. The ten have 1,600 a month.
- **One site alone is a sign, not a proof.** Five points need about 500 to 1,300 visits before and after. No site has them in a month: on Inference, five points
  are two people.
- Look on the 14th and the 30th day after a change is live, with the same length of time before it, and write the result in that site's ADR. A change that did
  nothing in 30 days is taken back or replaced.

## Consequences

- Some sites will miss their goal. Flisk.si and Chat may be doing their job at a high bounce rate, and we say so instead of adding pages.
- We compare with the numbers in this table. Search is counted without `/embed` on both sides, once number 9 is live.
- The other sites follow with what worked here.

## What we learned while building (December 27, 2026)

The First pages and Arrivals lists are live and work on the real store. They and the code of the sites changed five things in this plan. The table above
stays as it was scored.

- **Number 4 is worth more than its score.** Of the 259 visits to Ranker, 170 began on one of three product pages and 158 of those saw no other page. 66 began
  on the home page and 55 left. So the product page is the next change on Ranker, right after number 2.
- **Number 5 (Inference) will not lower the bounce rate.** Each `?section=` link loads a page, and the tracker already counts that as a second page view. A path
  for each section would only show which one was opened. It also touches the sign-in. Not built, unless the owner wants it for the list of pages.
- **Number 8 (Pages) was partly wrong.** The bar did have a link to everything a person published, but it only said `@name`. It now says how many more pages
  there are.
- **Websites sends people to Games on purpose:** 114 visits to Games came from there. Such a visit counts as a bounce on Websites and may be a good one. Read
  its quiet visits as well.
- **Number 10 (Chat) is already there.** Chat sends the event `owned` for the first answer of a chat, so such a visit is not a quiet one. Nothing to build.

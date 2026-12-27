# Where visitors come from: fix the count, tag our own links, and ask

Status: accepted, December 27, 2026, by the owner. Step 1 is built (December 27, 2026). Steps 2 to 4 wait until the owner asks for them.

We want to know which place brings people to Flisk, so that we do more of what works. Today the biggest source is "Direct / None". It sounds like
people who typed the address. It means that we do not know.

## What we found

Page views in our own log from December 20 to 27, 2026. The samples are small, under a hundred visitors for each site.

| | flisk.sh | ranker.flisk.si |
| --- | --- | --- |
| Visitors whose **first** page has no known source | 71% | 46% |
| Of those, the ones who landed on the home page | 76% | 81% |
| Visitors in "Direct / None" who did have a source on their first page | 8% | 12% |

There are four causes, and only the last one is outside our control.

1. **We count our own pages as "Direct".** Somebody comes from Hacker News and opens a second page. The second page was opened from our own site, so
   `classifySource` calls it "Direct / None", and the person is in both lists. In a single-page app, a tag is also lost on the second page.
2. **We hide our own sites.** On flisk.si, a visitor from chat.flisk.si or any other `*.flisk.si` site is "Direct / None".
3. **We hardly tag our links.** The links on the GitHub organization page have tags. The flisk.sh links in the README of flisk-cli, the `homepage` on
   npm and the links that the CLI prints have none. A link in a terminal, a PDF or most apps sends no referrer, so without a tag nothing is left.
4. **Some places never say.** In [a test by SparkToro](https://sparktoro.com/blog/new-research-dark-social-falsely-attributes-significant-percentages-of-web-traffic-as-direct)
   in 2023, every visit from Slack, Discord, WhatsApp, Mastodon and TikTok came without a referrer. The apps of ChatGPT and Claude
   [send none either](https://www.searchpilot.com/resources/blog/how-does-ai-traffic-show-up-in-analytics) (May 2026). In October 2026 ChatGPT's website
   [lost its tag and its referrer](https://seroundtable.com/utm-parameters-missing-chatgpt-42299.html) for about a week, because of a bug.

Some unknown visitors may also be robots. On Ranker most of them had the same browser and system and opened one page. We cannot tell from this.

A tag also says only where the click was. It cannot say that a friend told somebody about Flisk and they searched for the name later.

## Decision

Four steps, in this order. Each one is useful without the next.

### 1. Count a source once, and call unknown "Unknown"

- A page opened from the same site gets the source "Same site". The lists of sources and channels leave it out, so only the way in counts.
- After the first page, a single-page app sends its own address as the referrer.
- A visit from another tracked Flisk site shows that site's name, also on flisk.si.
- "Direct / None" is shown as **"Unknown"**, with the pages where those people landed. Somebody who lands deep in the blog followed a link.
- Readers of Hacker News through other sites and apps (hn.algolia.com, Materialistic and others) count as Hacker News.

Old records keep their old source, so the lists Sources and Channels before and after the change cannot be compared. The Arrivals list can: it looks
only at the first page of a visit.

As built: the record still says "Direct / None" and only the page says "Unknown" (`src/source.js`), so the rules for scrapers and floods work on old and new
records. A tab that somebody opened from another page of the same site shows as "Same site" in Arrivals, because there it is a visit of its own.

### 2. Every link that we place outside our sites has a tag

- `utm_source` names the place and is always there: `readme`, `npm`, `cli`, `handbook`, `devto`. `utm_campaign` names the link, when one place has several.
- One list in this repository, `docs/links.md`, has every tag, where the link is and who can change it. A tag is never used for two places.
- Not tagged: links inside a Flisk site, because a tag there would replace the real source; addresses that a program reads, such as
  `install.sh` and the schemas; and posts on Hacker News, which already show up by themselves.
- A GEL guard can find links without a tag later. That needs a decision in flisk-sh/gel.

### 3. Ask one question, after somebody got something

After a person copies the install command on flisk.sh, a small line appears below it: **"Where did you hear about Flisk?"**

- The answers are buttons: Hacker News, GitHub, Google, an AI assistant, a friend or colleague, a post or video, somewhere else.
- It blocks nothing, there is no text field, and one press closes it. The order of the buttons changes, so that the first one does not win by its place.
- The press is a normal event, such as `heard-hacker-news`. No new kind of record is needed, and it is counted under Events today.
- It appears once for each page load. We do not store that somebody was asked.

This is the only step that can see a friend, a chat or an AI app. We compare it with the measured source of the same visit.

### 4. Show what each source leads to

For each source: visitors, how many opened a second page, and how many copied the install command. The tab id already joins these within one visit, so
nothing new is stored. Ten people who install are worth more than a hundred who leave, and the list of sources cannot show that today.

## The order, scored

Impact, confidence and ease, each from 1 to 10. These are estimates.

| Step | I | C | E | Total |
| --- | --- | --- | --- | --- |
| 1. Count a source once | 6 | 10 | 8 | 480 |
| 2. Tag our own links | 7 | 8 | 8 | 448 |
| 3. Ask one question | 9 | 6 | 7 | 378 |
| 4. Results for each source | 7 | 7 | 5 | 245 |

## The limits we keep

- No cookie, no code that lasts, and no click ID for a person ([ADR 0002](0002-visitors-get-no-cookies-owners-do.md)). A tag names a place.
- We do not try to find out who somebody is ([ADR 0009](0009-active-visitors-show-bugs-and-leads.md)).
- `a.js` stays at 1,000 bytes gzipped or less. It was 997 before step 1 and is 996 after it.
- $0. Steps 1 and 2 add no requests, step 3 adds one for each answer, and step 4 adds reads that are cached.
- The European data protection board says that [tracking links fall under the cookie rule](https://edpb.europa.eu/system/files/2024-10/edpb_guidelines_202302_technical_scope_art_53_eprivacydirective_v2_en_0.pdf)
  (paragraphs 49 to 51). Whether that covers a tag that names only a place is not said there. We use such tags already. This is not legal advice, and the same question is open
  in [ads ADR 0003](https://github.com/flisk-sh/ads/blob/main/docs/adr/0003-measure-a-campaign-not-a-person.md).

## Considered options

- **More `utm` tags and nothing else.** Rejected: it does nothing for causes 1, 2 and 4.
- **Short links of our own, such as flisk.sh/go/x.** Rejected for now: they count clicks, but a chat app that opens the link to make a preview counts too, every click costs a request, and
  each link stops working when the redirect does. Look at it again for print, where a long address cannot be typed.
- **A cookie, or a click ID for each visitor.** Rejected: it would join a visit on Monday to an install on Friday, and it follows a person.
- **Guessing the source from the time or the network.** Rejected: a guess would look like a measurement.
- **Asking at sign-in.** Later, if too few people answer on flisk.sh: it reaches fewer people, and needs a place to store the answer.

## Consequences

- "Unknown" stays, and it will not be zero. The goal is a smaller number that we can believe.
- People who answer are not like people who do not, and memory is wrong at times. The answers show a direction.
- Somebody who comes back days later without the link is Unknown again.
- Other code looks for "Direct" too, and must treat "Same site" as no source: `PROXY_NETWORKS` and `FLOODS` (`src/stats.js`), the first source of a
  visitor (`src/journeys.js`, `src/visitors.js`), the insights (`src/insights.js`) and `referrerPage` (`src/ingest.js`). Old records keep the old name.
- `README.md`, `PRIVACY.md`, `docs/tracker.md` and the skill change together with the steps that touch them.

## How we know that it worked

Look 30 days after steps 1 to 3 are live. It worked if fewer than half of flisk.sh's visitors are Unknown on their first page (71% now), and at least 20
people answered the question. With fewer than 20 answers, move the question before asking more of them.

# Topics from Search, Maps and Library are kept apart from the visits

Status: accepted, December 26, 2026. Follows [flisk-sh/trends ADR 0007](https://github.com/flisk-sh/trends/blob/main/docs/adr/0007-search-maps-and-library-count-one-topic-from-a-list.md), which has the reasons.

The three sites turn a search, an opened place or an article into one word from a fixed list, in the site itself. This is what we do with the word.

- **It comes in the scroll message** (`k`), which `h.js` sends anyway when a page closes, and never with Do Not Track or Global Privacy Control. So there is no new request. `h.js` reads it from `data-flisk-topic`. When a tab that was hidden before gets a new topic, one more message goes out.
- **Only words from `TOPICS`** in `src/topics.js`, and only from the site they belong to. Anything else is dropped without a log line, so a page cannot send text through it.
- **A table of its own**, `topic_people`, with the day, the site, the word and a code for the person. Not Analytics Engine: a record there has the minute, the town and the network, and all 20 text fields are taken (ADR 0013, correction).
- **The code has the word in it**, so two words of one person cannot be joined.
- **When a day is over**, its codes are deleted, and `topic_days` keeps the count from 5 people on, for 90 days. `GET /api/trends` does this, and Trends asks for it several times a day.
- **In the public list** a word is an item with `kind: 'topic'`. Its number is the busiest of the last 7 days, because codes of two days cannot be compared. It is in `byDay`, not in `byHour`, and the site gets no total.
- **The check after a deploy** (ADR 0014) stores a topic too, reads it and removes it. Its site is in no list.

## Considered options

- **Estimate the people of a week from town, network and browser, as for visits (ADR 0008).** Rejected: a topic has none of these next to it, on purpose.
- **A word in the page view message.** Rejected: `a.js` has to stay under 1000 bytes, and page views are also sent with Do Not Track.

## Consequences

- Each topic costs two or three rows written in the database. They count in `CLICKS_PER_DAY`, so they cannot use up the free plan.
- A person who closes the browser in a way that sends no last message is not counted.
- Somebody can send false words, as they can send false page views. They can only choose from the list.
- Until the next day begins, whoever runs Flisk could see that some code met a word today, not who.

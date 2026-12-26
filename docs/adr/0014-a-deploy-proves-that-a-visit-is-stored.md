# A deploy proves that a visit is stored

Status: accepted, December 26, 2026. Adds to [ADR 0012](0012-issues-are-shown-first-and-go-to-gel.md) and
[flisk-sh/gel ADR 0070](https://github.com/flisk-sh/gel/blob/main/docs/adr/0070-gel-notices-when-analytics-stores-nothing.md).

On December 26, 2026 a deploy wrote 21 text fields to each record. Analytics Engine takes 20 and drops the whole record without an error. Every page and
`/health` answered 200, the tests were green, and for about 11 hours no visit was stored. GEL now notices such a silence after 10 to 18 hours. A deploy can know it within minutes.

**The last step of a deploy sends one test record to the live Worker and reads it back** (`scripts/store-check.mjs`). When it does not arrive, or comes back changed, the Deploy run is
red, and GEL's list of red default branches has it.

- **The same code as a visit.** The record goes to `/e`, the address of the beacon, and is written by the function that writes every visit (`record` in `src/ingest.js`). It only skips what
  refuses robots, unknown sites and too many visits.
- **It is in no number.** It is stored under the name `store-check`. That name has no dot, so nobody can add it as a site, and every query names its sites. A test holds every query to that. So it is not on
  a page, not in `/api/issues` (`lastStored`, `quietHours`) and not in `/api/trends`.
- **No new key and no open door.** The deploy already holds the token that reads Analytics Engine, and gives it to the Worker as `CF_API_TOKEN`. It signs the body and the time with it (HMAC-SHA-256). The token is
  not sent. A signature is good for that body, for five minutes. Somebody who had one could only write more records that nobody counts. This is a deploy and its own Worker, not one service that calls another
  for a person, so [connectors ADR 0129](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0129-service-tokens-are-jwt.md) does not cover it and no login is added.
- **The new version, not the old one.** For some seconds after a deploy the old version may still answer, and it stores well. The Worker says which version wrote the record, and the check goes on only when it is the
  one that Wrangler calls live. Each try has an address of its own, so a record from the old version cannot pass.
- **The deploy reads by itself**, with the function behind the dashboard (`runSql`), so the Worker has no address that reads the record.

## How long it waits

Cloudflare's documentation does not say how soon a record can be read. We asked every 5 seconds for 24 minutes on December 26, 2026 (17:27 to 17:51 UTC) when each new real record first showed, reading only
times. The 11 records showed after 43 to 73 seconds, the middle one after 62. So the first read is after 40 seconds, then one every 10, and the check gives up after 5 minutes, about four times the slowest. A good deploy costs
about 2 to 5 reads of the 10,000 a day and one or a few Worker requests; a bad one at most 27 reads.

## No rollback

The run goes red and the new version stays. The rollback of `safe-deploy` looks only at pages, before this step runs, and what comes after it never rolls back
([flisk-sh/.github ADR 0001](https://github.com/flisk-sh/.github/blob/main/docs/adr/0001-release-and-rollback.md)). By then the deploy has also set the Worker's secrets, and each of those made a new version, so "the version before" is no
longer the one that worked. And a missing record can also mean that Analytics Engine itself is slow, where a rollback helps nobody.

## Considered options

- **Let `/health` write and read a record.** Rejected: it is public, so anybody could write records and use up the 10,000 reads a day.
- **A service token (connectors ADR 0129) or GitHub's own token (0150).** Rejected: both add an identity and a rule to look after, for a caller that already shares a secret with this Worker.
- **Only the tests.** They now refuse a record over the limits, also by size. But they know the limits that we know. This finds the others too.
- **A test record every hour.** Not now: gel ADR 0070 looks for a silence that starts without a deploy.

## Consequences

- A deploy takes about a minute longer.
- When Analytics Engine is down or very slow, a good deploy goes red. Running it again is enough.
- When Cloudflare refuses the read token, the deploy was only a warning before. Now it is red, because nothing can be proved.
- Page views are proved. The code only for clicks, events and the GitHub page (`src/org.js`) runs in the tests, not here. They write the same fields.

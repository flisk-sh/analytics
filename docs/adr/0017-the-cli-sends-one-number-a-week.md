# The Flisk CLI sends one number a week, to an address of its own

Status: accepted, December 27, 2026, by the owner. Changed by [ADR 0023](0023-the-weekly-totals-of-the-cli-are-kept.md): the weekly totals are kept in D1. Belongs to
[flisk-cli#1434](https://github.com/flisk-sh/flisk-cli/pull/1434), which asks people once whether they want to share the number.

Flisk wants to know how many projects have a healthy stack each week. The CLI has never sent anything. People who say yes to its question send one request a week, for example
`{"week":"2026-W52","healthyStacks":2}`. This is where it goes.

**`POST /cli` stores the week and the number as one Analytics Engine record, and nothing else** (`src/cli-count.js`).

- **Nothing about the sender.** No IP address, network, place, user agent or visitor code is read for the record or stored. Cloudflare sees the IP address while it handles the request, and the CLI's
  documentation says so. Analytics Engine adds the time of arrival by itself.
- **It is in no number of a website.** The records have the name `cli-weekly`. It has no dot, so nobody can add it as a site, and every query names its sites ([ADR 0014](0014-a-deploy-proves-that-a-visit-is-stored.md)).
- **Strict.** Only this week or one of the twelve before it, and a whole number from 1 to 100. A field that is not known is refused, so the CLI cannot send more without a change here and in the privacy page.
- **No D1 and no Durable Object.** Their free daily limits are shared by all Flisk services and have run out before.
- **A cap of its own**, `CLI_PER_DAY`, 5,000 a day for each data centre (approximate, like `DAILY_CAP`). A flood here takes nothing from the visits' own cap.

## The bot check

GEL can turn on Cloudflare's bot check for every site when the day's free requests run out, and a CLI cannot pass one. Nothing has to change for this address: the check never covers
analytics.flisk.si, and it meets only `GET` requests (`NEVER` and `expression` in `lib/quota-gate.mjs` of flisk-sh/gel, read on December 27, 2026).

## Cost

$0. Each person who said yes costs one Worker request and one record a week. A thousand people on the same Monday are 1% of the 100,000 free requests and 1% of the 100,000 free records of that day.

## Considered options

- **The beacon, `/e`.** Rejected: it stores the city, the network and a visitor code, and it refuses what is not a browser.
- **A table in D1.** Rejected for now: easier to keep for years, but it uses the shared daily limits.
- **A signature or a key in the CLI.** Rejected: the CLI is public, so anybody could copy it.

## Consequences

- Anyone can send a false number. It shows a direction and does not prove anything.
- The page is `/cli-weeks` (ADR 0023). The records can be read with one query on Analytics Engine:
  `SELECT blob1 AS week, SUM(_sample_interval * double1) AS stacks, SUM(_sample_interval) AS computers FROM flisk_analytics WHERE index1 = 'cli-weekly' GROUP BY week ORDER BY week`
- Cloudflare keeps the records for three months, so ADR 0023 keeps the weekly totals.
- One person's record cannot be found again, so it cannot be deleted on request either. The privacy page says so.

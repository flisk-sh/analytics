# The weekly totals of the Flisk CLI are kept, and have a page

Status: accepted, December 27, 2026. The owner asked for the page. Changes [ADR 0017](0017-the-cli-sends-one-number-a-week.md).

Cloudflare deletes the records of the CLI after three months, and nobody could see the numbers without writing a query.

- **Each count is also added to a row for its week**, in the D1 table `cli_weeks`: the healthy stacks and how many computers sent one. The rows are kept for good. They are two sums, with nothing about a sender.
- **`/cli-weeks` shows them**, only to Flisk's own people in a browser. It reads at most 52 rows, asks Analytics Engine nothing and has no script.
- **The record in Analytics Engine stays.** ADR 0017 left D1 out because its daily limits are shared and have run out before. So when D1 does not take the count, the record is still there for three months, the log says so, and the CLI notices nothing.

## Cost

$0. One row written for each person who said yes, each week: 1,000 people are 1% of the 100,000 free rows of one day. A page view reads up to 52 of 5 million.

A week takes 2,000 computers at most (`MOST_COMPUTERS`). The address is open to everybody and `CLI_PER_DAY` counts per data centre, so without this a script could use up the 100,000 rows that all Flisk
services may write in a day. Now it can write 26,000, once. When real use comes near 2,000 computers a week, raise it.

## Considered options

- **Copy the sums out of Analytics Engine now and then.** Rejected: it needs a timer or a visit to the page, and a week still grows for twelve weeks, while its first records are already deleted.
- **A public page.** Not now: the numbers start very small, and anybody can send a false one.

## Consequences

- Counts from before this change are not in the table. The CLI could not send a real one before Monday, December 28, 2026.
- A false number stays in its week for good. A row can be corrected by hand.

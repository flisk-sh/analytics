# 0035. A summary of each Flisk website goes to Flisk Traces once a day

Status: Accepted (2026-12-30, asked by Kate).

## Why

Pages were changed to lower the bounce rate without reading what visitors did on them: reading it needs an Analytics sign-in for the account that owns the site. Kate asked that this is read from Flisk Traces only, and that Traces gets what it lacks.

## Decision

- Once a day, for each of Flisk's own websites, Analytics sends Traces rows of kind `sampled` (`src/usage-report.js`): one with visitors, visits and bounce rate of 7 days against the 7 before, and one each for phone and desktop with the clicks on the home page.
- A click is named by its section, tag, event name (`data-cta`) and link. The words of a control or of a page are never sent.
- There is no cron trigger. The first requests of a day send one website each.
- Websites of other people are never sent.

## Consequences

- The numbers can be read where errors are read, and are gone after 14 days.
- Traces must give `sampled` rows to GEL's job, which is a change in flisk-sh/traces and flisk-sh/gel.
- A day with fewer requests than Flisk has websites sends only some of them.

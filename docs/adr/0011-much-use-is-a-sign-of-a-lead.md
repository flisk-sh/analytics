# Much use of a site is a sign of a possible customer

Status: accepted, December 25, 2026.

Somebody who comes back, tries the demo and looks at prices is more likely to buy than somebody who reads one page. We had no way to see
them: the numbers count everybody the same.

[Active visitors](0009-active-visitors-show-bugs-and-leads.md) marks a **possible lead** when at least two of these are true, and says which:

- active for 10 minutes or more
- came on two days or more
- looked at prices, install, sign-up, a download or a demo

A group that is surely more than one person is never marked.

We do not know who a lead is and do not try to find out. We use the mark to make the page better for people like this, or to offer help
on the page. Contact starts with them.

## Considered options

- **Time alone.** Rejected: a tab left open looks like half an hour of use. Only time between actions counts.
- **Buy the company name behind a network.** Rejected: it breaks what we promise visitors, and most networks are home providers.
- **A message for each lead.** Not now. First see how often the mark is right.

## Consequences

- The words that count as interest are a list in `src/visitors.js`. A site with other names for its prices needs them added.
- Bots, VPNs and our own people can be marked. The page shows the network and the steps, so a person can judge.

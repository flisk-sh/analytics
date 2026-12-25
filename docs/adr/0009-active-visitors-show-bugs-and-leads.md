# Active visitors show us bugs and possible leads

Status: accepted, December 25, 2026.

Most people who use a site never write to us. Somebody from San Mateo opened flisk.sh on December 19 and 22, 2026, went through the demo and
the sandbox, pressed the free plan and opened the quickstart. We found it by chance. Such a person meets our faults before we do, and
may want to buy. Traces do not fill this gap: they show requests that failed, not a person who tried four times and left.

There is now a page, **Active visitors** (`/visitors`):

- It lists who did the most on our sites in 30 days, on all sites together. In a site's log, the network opens one visitor, and the place
  opens everybody from there.
- Visits are put together by network, country, city, browser, system and kind of device, as in [ADR 0008](0008-a-person-who-comes-back-counts-once.md).
  When one site saw two visitor codes on one day, the page says it is more than one person, and does not call it a lead.
- **May have hit a problem** uses the signs of "Visitors who may be stuck". A button copies the steps for an agent that fixes the site.
- **Possible lead** needs two of these: active for 10 minutes, came on two days, looked at prices, install, sign-up or a demo.
- Minutes count only between two actions at most 10 minutes apart. The tracker does not see reading, so the number is a minimum. The time
  between a tab's first and last action was no use: one visitor with two actions had "30 minutes".

## The limits we keep

- Nothing new is stored, no cookie is set, and the visitor code still changes every day. ADR 0002 stands.
- We never try to find out who somebody is: no buying of names for a network, no matching with accounts or mail. A lead here is a reason to make
  the site better for people like this, or to offer help on the page. Contact starts with them.
- Only the people in `ALLOWED_LOGINS` see it, signed in with a browser, and only for Flisk's sites. No API key, MCP tool or service gets it. Other owners
  chose this tracker because it does not follow people. Opening it to them needs a new decision.
- `PRIVACY.md` says that we do this.

## Considered options

- **Open it to every owner.** Rejected for now, for the reason above.
- **A cookie or a code that lasts.** Rejected: more exact, but it follows a person.
- **Group by network number alone.** Rejected: thousands of people share one.
- **A mail for each lead.** Not now. First see how often the signs are right.

## Consequences

- It can be wrong both ways: a phone and a laptop are two visitors, and two neighbours with the same browser on different days are one.
- Bots and VPNs can look active. The page shows the network, so a person can judge.
- Records are kept for three months and the page looks back 30 days, so an old visitor is gone. Before December 23, 2026 there is no network name.
- The list costs two reads and is kept for 10 minutes; one visitor costs one.

# Scrapers on rented addresses are left out of the numbers

On December 25, 2026 most visits to videos.flisk.si were not people. They run a real Chrome, so the beacon's checks (user
agent, `Accept-Language`, hosting networks) let them through. They rent their addresses from proxy sellers, and each visitor
opens one page, comes from nowhere and runs desktop Linux. We want to recommend videos by what people watch, and these
visits would decide the order.

A visit is now left out of every chart, list and log when all of these hold:

- its network is on `PROXY_NETWORKS` in `src/stats.js`,
- it is a desktop Linux browser,
- it came from nowhere (`Direct / None`).

The rule is applied when the numbers are read, like `FAKE_SOURCES`. Records are not changed.

What it leaves out, in the newest 200 page views of each site that have a network name: 118 of 176 on videos.flisk.si, 155 of
200 on ranker.flisk.si, 38 of 38 on cilytics.flisk.si, and nothing on chat.flisk.si, flisk.sh and flisk.si.

## Considered options

- **Drop them in the beacon.** Rejected: a mistake would lose people's visits for good, and the visits already stored would stay
  in the numbers for three months.
- **Leave out all desktop Linux visits that came from nowhere.** Rejected: that is also how many developers visit us.
- **Leave out every visit from these networks.** Rejected: somebody may use one for a VPN. An iPhone on one of them is kept.
- **Leave out visitors who open one page.** Rejected: most real visitors do that too.
- **Judge by network number (ASN) alone.** Rejected: AS6079 carries both a proxy seller and the homes of RCN, an internet
  provider. So RCN is listed only where its name is on another carrier's number, and the scrapers on AS6079 under its own
  name are still counted.

## Consequences

- Past visits are corrected too, back to December 23, when network names were first stored. Older ones cannot be told apart.
- A person on desktop Linux at one of these networks who types the address (Chromebooks count as Linux) is
  not counted. If a link brought them, only the page they landed on is: every later page, event and click of a visit is
  stored as `Direct / None`. That is why no network with ordinary home customers is on the list.
- About a third of the visits with a network name on videos.flisk.si remain, and some of them still look like the same
  scrapers on ordinary home networks. This makes the numbers better, not clean.
- The list has to be kept up by hand. Look at the Networks tab when one site suddenly gets many visits of one page each.
- These visits still use up the daily limits, and the click map and scroll depth (kept in D1, without a network) still have them.

# 0006. Sign-in is open to everyone, with limits

Status: Accepted (2026-12-24, by the owner)

## Context

Until now only the logins in `ALLOWED_LOGINS` could sign in. The new course on learn.flisk.si asks a learner to add Flisk Analytics to his own app and see his own event, so a stranger has to get in. Three free limits are shared by everyone:

| Shared, for a day | Free plan | Used by |
| --- | --- | --- |
| Worker requests | 100,000 | every Flisk service. Ship was down for it on 2026-12-21 |
| Analytics Engine | 100,000 records written, 10,000 SQL reads | this service |
| D1 | 100,000 rows written, 5 million read | every Flisk service |

## Decision

**Who.** `OPEN_SIGN_IN = "1"` lets everyone in who signs in with GitHub. `ALLOWED_LOGINS` stays the list of Flisk's own people, who have no personal limits. Sign-in, sessions, API keys and service tokens all ask the same function, `allowed()`.

**Limits for each person off the list**, all in `wrangler.toml`:

| What | Limit | Why this number |
| --- | --- | --- |
| Websites | 3 | the owner's choice |
| Page views, link clicks and events a day | 1,000 | the owner's choice. 30 people at the limit reach `DAILY_CAP` |
| Clicks and scrolls a day | 500 | 40 people at the limit reach `CLICKS_PER_DAY` |
| API keys | 5 | the owner's choice |
| Reads of the numbers a day | 500 | below |
| Different websites in three months | 10 | below, under Remove |

The daily counts are in the Cache API, like `DAILY_CAP`: free, and approximate. A visit over the limit gets the same 204 and is not stored. A page or an API call says what the limit is and that it starts again at 00:00 UTC. The places for websites and keys are counted inside the insert, so two requests at the same moment cannot both take the last one.

**Reads.** One read is one query that no cache answered; the heatmap's D1 queries count too. A site's page costs 11 SQL reads (13 since ADR 0008, 15 since ADR 0032; 4 for the totals, 1 for current visitors, 6 lists), 1 for the log, 1 for stuck visitors and 3 for the heatmap: 16. Then it asks again by itself:

| Page | Asks | Reads |
| --- | --- | --- |
| A site, open and visible | the log every 30 seconds, stuck visitors every 3 minutes | 140 an hour, before this change |
| The same, now | the log every 30 seconds for ten minutes, then every 2 minutes | 65 in the first hour, 50 in each one after |
| Install, waiting | the newest visit every 10 seconds for 5 minutes, kept for 20 seconds | 15, and 5 when it is there. It was about 35 |

A busy day (5 page openings, 3 hours open, 3 installs, 10 questions by an agent) is about 80 + 165 + 60 + 110 = 415. So 500 for a person. Twenty such people would use up all 10,000, so everybody off the list together gets 7,000 (`OPEN_READS_PER_DAY`), and Flisk's own numbers keep the rest. A learner's normal day is about 100.

D1 counts every row that a query goes over, 5 million a day for all Flisk services together. One heatmap goes over the clicks of its page five times. With 500 clicks a day for 30 days that is 15,000 rows each time, so 500 reads could be more than 5 million rows, from one person. So each 500 rows that D1 says it went over count as one more read, also older days and other pages that do not match, and also for the sentence about dead clicks on a site's page: about 250,000 rows for a person at most, and 3.5 million for everybody off the list, plus the requests that were already running. A page with few clicks costs nothing extra.

**Whose domain.** Whoever adds a domain first reads its numbers. That was fine between friends. Now:

- `flisk.si`, `flisk.sh` and everything under them are refused, and so are Flisk's GitHub pages.
- Except a Ship app that can be theirs. Ship names an app `<repo>-<owner>.app.flisk.si`, cut at 40 characters, with 6 more characters when the name is taken. The address must end in the person's GitHub name. When Ship cut the name, 12 characters of it are enough. An address that ends in `-flisk-sh` is Flisk's own, also for the GitHub account `sh`.
- Addresses that many sites share, like `github.io` or `co.uk`, are refused. This is a short list of the common ones, not the full Public Suffix List.
- Any other domain is first come, first served, as before. Adding somebody else's domain shows nothing: a record is only made when the script on that site names that domain, and its owner gets the script here after adding it.

**Remove.** A site's page has a Remove button, with a page that says what stays. The visit records stay at Cloudflare for three months and cannot be deleted. So the domain is held for 95 days: nobody else can add it, and the person who removed it can. The row holds a keyed hash of their GitHub id, no name. Removed sites count towards the 10 different websites in three months, also after "Delete my data"; otherwise one person could add and remove any number of domains and hold them all.

**Delete my data.** A stranger needs a way out, and account.flisk.si does not cover Analytics yet: `GET` and `DELETE /person-data` (flisk-sh/connectors ADR 0136) are missing here, and this service does not have the public key of account. Until then the cabinet has the button, on `/data`. It follows 0136 where it can: only a press by the person, a sign-in within the last hour, the typed GitHub name, and an answer that says what stays.

**Smaller changes that came with it**

- The beacon keeps the list of sites for ten minutes instead of one, except when the site is not on it. D1 counts each row read, and the list now grows with strangers.
- "Don't count me" rules apply only to queries about that person's sites, and a person keeps 10. A stranger's rules used to go into everyone's queries.
- A visitor who is signed in as somebody else is never taken for the owner. In a classroom two people can share an address and a kind of browser.
- Adding a site through `/api/sites` with the sign-in cookie must come from our own pages. Apps on `*.app.flisk.si` count as the same site for a browser, so without this any of them could fill a person's 3 places.

## Rejected

- **Keep a list and add learners by hand.** Nobody waits a day in a course.
- **An exact count in a Durable Object or D1.** One more write for every visit, out of another shared free limit, for a number that does not have to be exact.
- **Prove a domain with a DNS record or a file.** Right for a product where a wrong claim shows something. Here it shows nothing, and it is one more hard step in the course.
- **Ask Ship who owns an app.** Exact, but it needs a new call, a new key and Ship to be up when a person adds a website.
- **Delete the records of a removed site.** Analytics Engine cannot.
- **Free a removed domain at once.** The next person to add it would read three months of somebody else's visitors.
- **Forget who removed a domain after "Delete my data", as Ship does with names.** Then deleting would be the way around the limits, and the person could not come back to their own site for three months.

## What is still a risk

- **A refused visit still costs one of the 100,000 requests**, and each page view with clicks costs two or three. One popular site of a stranger, or a person who does it on purpose, can use them up, and then every Flisk service stops until 00:00 UTC. No limit here prevents that. To stop one site, block requests to `/e` from its `Origin` with a Cloudflare security rule: those never reach the Worker.
- **The daily counts are per data centre.** A site with visitors all over the world, or many requests at the same moment, gets more than its limit. Each isolate of the Worker remembers its own totals, so requests at the same moment are all counted there, but the ones that started before the count was full still finish. `DAILY_CAP` has the same weakness.
- **30 busy people fill `DAILY_CAP`** in one data centre, and then Flisk's own sites are not counted there either.
- **The hyphen can be read two ways.** `a-b-c.app.flisk.si` is repo `a-b` of `c` and repo `a` of `b-c`. A person whose whole GitHub name is the end of another's can add that address first. They see no numbers unless the real owner uses the script with it, but the real owner then hears "belongs to someone else" and has to write to us. The same goes for Founder's sites, which also live under `app.flisk.si`.
- **An app from a repository of an organization** cannot be added by a person, because the address ends in the organization's name.
- **Anyone can send made-up visits** for any site, as with every script like this.
- **A person who changes their GitHub name** starts again with empty limits (ADR 0003: rows are kept by name).
- "No consent banner" on the front page is now said to strangers. ADR 0002 leaves that legal question open, and `PRIVACY.md` tells owners so.

## How to switch it off

Remove `OPEN_SIGN_IN` from `wrangler.toml` and merge. Nobody off the list can sign in or use a key, and open sessions stop too. Their sites are still counted. To stop that as well, set `PERSON_EVENTS_PER_DAY` and `PERSON_CLICKS_PER_DAY` to `"0"`. The scripts on their sites keep sending requests until a security rule blocks them.

While it is off, nobody off the list can reach "Delete my data", so requests by mail must be done by hand.

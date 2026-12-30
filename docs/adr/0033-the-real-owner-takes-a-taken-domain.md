# 0033. The real owner can take back a domain

Status: Accepted (2026-12-30, asked for by Kate: no name may stay out of reach because somebody else took it first)

## Context

ADR 0006 gives a domain to whoever adds it first. A stranger saw no numbers that way, but the real owner was told "That site belongs to someone else" and had to write to us.

## Decision

- Adding stays as it was: no proof, first come.
- When somebody else holds the domain, a person who controls the website can take it. The website has a file at `/.well-known/flisk-analytics.txt` with the line `flisk-analytics <GitHub name>`. The answer to "add" says so.
- Only the domain and its `www` address are asked, over HTTPS.
- The site, with its link clicks and click map, moves to the new owner. The link to a Flisk project is cleared. The limits of ADR 0006 still hold.
- A domain that its holder removed stays held for 95 days (ADR 0006): the old numbers are not handed to anyone.

## Alternatives

- **Ask every person for a proof when they add.** One more hard step for everybody, for a rare case.
- **Leave it to mail.** Needs a person on our side each time.

## Consequences

- Whoever can write files on a website can read its numbers. They could already add the tracker to it.
- A Ship app under `app.flisk.si` cannot prove itself this way: a Worker cannot fetch that address of its own zone. Its address names its person (flisk-sh/ship ADR 0059), so another person rarely holds it.

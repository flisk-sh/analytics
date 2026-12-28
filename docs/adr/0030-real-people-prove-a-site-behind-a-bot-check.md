# Real people prove a site behind a bot check

Status: accepted, December 28, 2026. Follows [ADR 0024](0024-the-level-of-every-product-is-worked-out-here.md) and GEL ADR 0117.

Some sites answer GEL's check with a bot check, so GEL can't say whether they work, and their products could not climb.

- GEL says `behind: true` for such a site when everything else about it is well. It does not try to get past the check.
- The product holds up when somebody was on the site in the last 7 days. Our counter runs as a script of the page, so a count means that a browser loaded it.

## Consequences

- This proves less than a look: a page that loads and is wrong still counts.

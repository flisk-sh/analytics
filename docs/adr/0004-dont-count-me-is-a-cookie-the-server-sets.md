# "Don't count me" is a cookie the server sets, once per browser

An owner's own visits kept showing up. `#flisk-ignore` is a `localStorage` flag, so it holds for one site in one browser,
and there are dozens of sites. It was also only read when a page loaded. The sign-in cookie lasts 7 days and never
reaches flisk.sh, where a mark covers one day and one network.

"Don't count me" in the cabinet now opens `/ignore`. One button there:

1. sets `fa_ignore=1` on `.flisk.si` for 400 days, which the browser sends with the beacon of every `*.flisk.si` site,
2. opens `flisk.sh/_f/ignore`, which sets the same cookie on flisk.sh, the other domain the Worker answers,
3. adds a `hidden_visits` row, so that past visits from the same country, city and system are left out of the owner's sites.

The beacon drops a request that carries the cookie before it does anything else, at no extra read.

## Considered options

- **Keep `#flisk-ignore` only.** Rejected: one action per site and browser is why it did not work.
- **A longer sign-in session.** Rejected: it still does not reach flisk.sh, and it keeps a session alive for a reason
  that has nothing to do with the cabinet.
- **Remember the owner's IP address.** Rejected: phones change it, and the service does not store addresses.
- **Set the cookie on every signed-in page load.** Rejected: a person who asked to be counted again would be opted out
  behind their back.

## Consequences

- One click per browser and device. A new browser, a private window or cleared cookies need it again.
- A site on any other domain (GitHub Pages, a custom domain) still needs `#flisk-ignore`: browsers block the cookie there.
- Past visits cannot be matched to a browser, because the visitor code changes daily. Hiding by country, city and system
  can also hide a stranger in the same city with the same system. Deleting the row brings the visits back.
- The cookie goes only to someone who asks for it, so ADR 0002 stands: visitors get no cookies.
- A link can send someone to `flisk.sh/_f/ignore` and opt them out, as a link ending in `#flisk-ignore` already can.

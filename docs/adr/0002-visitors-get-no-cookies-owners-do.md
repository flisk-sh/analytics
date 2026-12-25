# Visitors get no cookies, owners do

The tracker sets no cookie on the visitors of a tracked site. The cabinet does set cookies, on an owner who signs in. So
"Cookieless analytics" and a privacy page that lists four cookies are both true: they are about different people. We say
which one we mean every time, instead of calling the whole service cookieless.

## Considered options

- **A visitor cookie, as most analytics have.** Rejected: it would count people who come back on another day, but it
  follows them, and not doing that is why a site picks this tracker.
- **No cookies anywhere, sign-in included.** Rejected: the cabinet would have to keep the session where page scripts can
  read it. An HttpOnly cookie is safer for the owner and changes nothing for a visitor.
- **Leave the sign-in cookies out of the privacy page.** Rejected: the page has to say what the code does.

## Consequences

- A visitor is known per day (a total over more days is an estimate, [ADR 0008](0008-a-person-who-comes-back-counts-once.md)). There is no "returned after a week" number; a product counts that from its own store.
- The tracker still uses browser storage: a random tab id (and, for a visit from the GitHub org page, the link's name) in
  `sessionStorage`, and the opt-out flag in `localStorage` for a person who asked not to be counted. "Cookieless" is not a
  claim about these. Whether a site needs a consent banner is a legal question that this decision does not answer.
- An owner who opens a `*.flisk.si` site sends their sign-in cookie with the beacon. It is read only to leave them out.
- A test fails when the tracker, its files or the beacon answer sets a cookie. `PRIVACY.md` lists the sign-in cookies and
  is kept by hand, so a new cookie in the cabinet has to be added there.

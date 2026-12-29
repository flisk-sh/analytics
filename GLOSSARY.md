# Flisk Analytics

Counts visits to websites without following the people who make them, and shows the numbers to the sites' owners.

## Language

**Visitor**:
A person who opens a tracked site. A visitor is known for one day only. A total over more days estimates how many
people came, from their network, place and kind of browser, and counts someone who comes back once.
_Avoid_: user, unique user

**Owner**:
A person who signs in to see the numbers of their own sites. An owner is not a visitor of those sites.
_Avoid_: user, customer, visitor

**Flisk's own people**:
The owners listed in `ALLOWED_LOGINS`. They have no personal limits.
_Avoid_: admin, staff, allowed user

**Held domain**:
The domain of a removed site, which only the person who removed it can add again for 95 days, because its visit records still exist.
_Avoid_: blocked, reserved (a reserved domain is one of Flisk's own)

**Tracked site**:
A website whose pages load the tracker.
_Avoid_: property, project

**Tracker**:
The script a tracked site loads to count visits.
_Avoid_: snippet (the one line of HTML that loads it), pixel, SDK

**Cabinet**:
The signed-in pages where an owner reads the numbers, adds sites and makes keys.
_Avoid_: dashboard, console, admin

**Cookieless**:
The tracker sets no cookie on a visitor. It is a promise about visitors of tracked sites; it does not cover the cabinet, and it does not mean that nothing is kept in the visitor's browser.
_Avoid_: "no cookies" with no word about whom, "this service is cookieless", storage-free

**Sign-in cookie**:
A cookie the cabinet sets on an owner, to sign them in and to show them a new key once. A visitor never gets one.
_Avoid_: tracking cookie, analytics cookie

**Tab id**:
A random value the tracker keeps in one browser tab to join its pageviews into a visit. It is gone when the tab closes and names no person.
_Avoid_: session cookie, visitor id

**Bounce**:
A visit with one page view. The bounce rate is the share of visits that are bounces. It does not say that the person was unhappy.
_Avoid_: exit, lost visitor

**Bounce change**:
The bounce rate of a period against the one before it, with its margin. Within the margin it is called unclear: with so few visits, chance alone can do it.
_Avoid_: improvement, trend

**Quiet visit**:
A bounce with no click on a link out and no event. Reading, scrolling and other clicks are not seen here, so a quiet visit can still be a good one.
_Avoid_: dead visit, real bounce

# A person who comes back counts once in a total

The visitor code changes every day, so a total over 30 days added the days up. On learn.flisk.si one person from Warsaw, on the same
network with the same browser on December 24 and 25, 2026, was "Polish 2". With few visitors that is a large part of the number.

A total now puts visits in groups of the same network, country, city, browser, system and kind of device. A group counts as many
visitors as it had on an average day that it was seen, rounded up. One person on three days is 1. Fifty customers of one
provider every day are 50. The chart still counts per day.

It is worked out when the numbers are read, from columns that were stored already. Nothing new is kept about a visitor, the visitor code
still changes every day, and ADR 0002 stands.

## Considered options

- **Count each network number (AS) once.** Rejected: one network has thousands of customers.
- **Keep the visitor code for 30 days.** Rejected: it follows a person, which we promise not to do, and past visits stay wrong.
- **Count a group by its busiest day.** It is a little better, but needs a subquery in a subquery, which Analytics Engine refuses.
- **Put the browser's language in the group too.** Rejected: 40 of 6,990 visitor codes sent two, and those people counted twice.

## Consequences

- It is an estimate. Two people who share all six and never come on the same day are 1. A person who uses a phone and a laptop, or
  two networks, is still 2.
- Network names are stored since December 23, 2026. Earlier visits are counted as before, so totals over 30 days still have some
  people twice until about January 22, 2027.
- Lists such as Countries and Languages count the same way.
- `/api/endowment` still adds the days up, because `gel endowment` compares it with earlier measurements.
- A site's page costs two more reads, and so does the sites page.

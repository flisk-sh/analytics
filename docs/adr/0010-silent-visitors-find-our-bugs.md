# Visitors who never write to us find our bugs

Status: accepted, December 25, 2026.

People use our sites, hit a fault and leave without a word. Our traces do not show this well: a trace is one request, and it is red only
when something failed. A person who presses the same button three times, or opens one page four times and goes, can leave only green traces.
That is a gap in how we find bugs.

What a visitor did is now a source of bugs next to traces:

- [Active visitors](0009-active-visitors-show-bugs-and-leads.md) marks **May have hit a problem** with the signs that "Visitors who may be
  stuck" already uses: an event that says so, the same page or button again and again, looking for help, many pages.
- One button copies the steps for an agent, which checks them on the live site and fixes the site by pull request.
- Traces stay the place for why a request failed. The visitor's steps give the site and the time to look up there.

## Considered options

- **Better traces only.** Rejected: they cannot show that a person did not understand a page.
- **Put the visitor code in each trace, to join the two.** Rejected: it would tie a person's questions in chat to their visits.
- **Open an issue for each sign by itself.** Not now. The signs also fire for a person who is only curious. First see how many are real.

## Consequences

- Somebody has to open the page. Nothing is sent by itself yet.
- A site shows trouble only as far as it sends events. A button without an event is seen as nothing at all.

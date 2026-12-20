# The analytics Worker is the only place the tracker lives

`a.js` and `h.js` are served by this Worker, as static assets from `public/`, on `analytics.flisk.si`. New snippets and
flisk.sh's own pages load them from there. Routes for `flisk.sh/a.js` and `flisk.sh/h.js` answer snippets installed
earlier with the same files. No other repository holds a copy.

Before this, flisk-sh/website kept a copy of the files so GitHub Pages could serve them without spending Worker
requests. Keeping the copy in step took a sync script, a scheduled workflow, a bot pull request, a signal from this
repository's deploy, and tests of the copy's behaviour. Each of them broke at least once: GitHub runs frequent schedules
late, branch rules refused the direct push, and a missed `h.js` left part of the tracker unserved.

## Considered options

- **Keep the copy, sync it better.** Rejected: the problem is that there are two copies, not how they are synced.
- **Serve the script from Worker code.** Rejected: every download would count against the free plan's daily requests.
  Static assets do not.

## Consequences

- A tracker change is live when the Deploy run passes; the run checks all four addresses serve the file in `public/`.
- If the Worker is down, the script does not load. It could not have recorded anything then either.
- An ad blocker is more likely to block `analytics.flisk.si` than a first-party address. A site that cares can proxy the
  script and send beacons to its own address with `data-api`, as flisk.sh does with `/_f`.

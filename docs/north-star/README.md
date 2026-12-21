# North Star: Flisk Analytics

Serves the org North Star: [docs/NORTH_STAR.md](https://github.com/flisk-sh/.github/blob/main/docs/NORTH_STAR.md).
Analytics does not start a Flisk stack. Its promise to a site visitor is "counted without a cookie and without a heavy
script". The part that can be measured with no login is what the visitor has to download.

**Metric:** gzip size in bytes of the live tracker a visitor downloads to be counted (`https://flisk.sh/a.js`, the file in `public/a.js`). Lower is better. The click map and scroll depth are in `h.js`, which `a.js` loads after the visit is sent; it is not part of the metric, and the limits below say so.

**Baseline:** Plausible's `script.js` (https://plausible.io/js/script.js), the tool this replaces on the Flisk sites, fetched
and gzipped the same way in the same run.

**Target:** the tracker is at least 1.25x lighter than Plausible's (`ratio` 1.25, `better` lower). The tracker also records
utm values and loads a click map, so matching Plausible is not free. Met since the split into `a.js` and `h.js` (2026-12-19): `test/events.test.js` keeps `a.js` at most 1000 bytes, and `.github/workflows/north-star.yml` re-measures every day.

**How it is measured:** `node docs/bench/north-star.mjs --write` (or `gel north-star --measure`). It downloads both scripts and
gzips them at level 9. No login, no dependencies.

**Limits:**
- Size is the cost to the visitor, not the value to the site owner. It says nothing about whether counts are right.
- Server-side compression differs a little from level 9. Both scripts are compressed locally the same way, so the ratio holds.
- It does not measure the beacon (one request per page per session) or the click-map batches.
- It does not count `h.js` (about 1.2 KB gzipped), which every visitor also downloads once the visit is counted.

**Brief numbers:** `docs/brief.json`. Visitors, visits, pages per visit and non-direct visitors come from the Flisk analytics
tool `site_stats` (30 days, read on 2026-11-29), recorded in `docs/brief-sources.md`. The test count is from the CI run linked there.

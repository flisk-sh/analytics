# A stage says before it falls

Status: accepted, December 28, 2026. Follows [ADR 0025](0025-the-chart-of-stages-is-drawn-from-one-answer.md).

A stage stays for two weeks after a product drops below its line, so one bad day changes nothing. In those two weeks the page showed only what was missing for the next stage.
The product with the highest rank had a red default branch and the page did not say so.

- **A product that keeps a stage only by the grace has `falls`**: `{ by, why }`, on `/stages` under what is missing, and in `GET /api/stages`.
- **`why` is what it lacks today** for the stages it has: a red branch, a fault, or numbers below the line.
- **`by` is the latest day it can fall** if nothing changes. For health it is 14 days after the last good look. For numbers the grace looks at the window of two weeks ago, so the fall
  comes within 14 days and `by` says that limit, not the exact day.

## Consequences

- The warning can go away by itself, when the numbers come back before the date.

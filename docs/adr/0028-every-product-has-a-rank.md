# Every product has a rank

Status: accepted, December 28, 2026. Follows [ADR 0025](0025-the-chart-of-stages-is-drawn-from-one-answer.md).

A stage says how proven a product is. Many products share one, so it does not say which is ahead of which. The owner asked for a rank.

- **The rank goes by stage, then by people in 30 days, then by days with a visitor.** A product in a later stage is always ahead, however many people an earlier one has: many visitors alone are not
  proof that it works.
- **Two products with the same numbers share a rank**, and the next one skips a number: 1, 2, 2, 4.
- **A product that counts no visitors has no rank.** It can't be compared, and last place would say something we don't know.
- **It is worked out in one place**, `ranked()` in `src/stages.js`, for `/stages` and `GET /api/stages`. Nobody types it in.

## Considered

- **One score out of points and weights.** Nobody can say why a product has 61 points, and the weights would be a guess.
- **A rank by people only.** A product that is often down would lead, and nothing would push it to get better.

## Consequences

- A rank can fall because another product climbed. What a product should do next is its stage's list, not its rank.
- The daily history keeps the stage, the people and the days ([ADR 0026](0026-the-stage-of-each-day-is-kept.md)), so an earlier rank can be worked out later without storing it.
- Only the owner sees it, like the stages.

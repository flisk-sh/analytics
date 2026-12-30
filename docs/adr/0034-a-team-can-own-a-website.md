# 0034. A team can own a website

Status: Proposed (2026-12-30). It is step 3 of [connectors ADR 0176](https://github.com/flisk-sh/connectors/blob/main/docs/adr/0176-a-team-can-own-things.md).

## Context

A website had one owner, a GitHub name. A second person who works on Flisk's sites could not see their numbers.

## Decision

- `sites.owner` is a GitHub name or a team id (`team_...`). A GitHub name cannot contain `_`.
- Every route asks `may(who, read or change, site)`. A member reads. An admin also removes the site and links it to a project.
- Analytics asks Login which teams a person is in, keeps the answer for 15 minutes, asks again before a change, and reads with the old answer for at most an hour while Login is down (`src/teams.js`).
- A website moves by a press on `/team`, by its owner who is an admin of the team. An admin can take it back. Only to a team with an admin from `ALLOWED_LOGINS`, so that a team is no way around the limits of one person. No key and no service can move one: it changes who sees the numbers.
- `team_people` keeps a copy of who was in which team, for the two things that cannot ask Login on each request: leaving a member's visits to the team's sites out, and the team's limits.
- A team with an admin from `ALLOWED_LOGINS` has no personal limits, and neither have its members when they read. The pages for Flisk's own people stay theirs alone.

## Consequences

- The copy is only as new as each member's last visit to the cabinet. A new member's own visits are counted until then. A removed one stays left out until then.
- "A team of Flisk's" means one with an admin from `ALLOWED_LOGINS`. Login makes only one team today. Before it lets anyone make teams, this has to name Flisk's team by its id.
- Flisk's people and their teams count as one owner where one website's visit is also counted for another, so that moving only some changes nothing there.
- When Login deletes a team (its only member deleted their data), its websites keep that id as owner and nobody can see them.

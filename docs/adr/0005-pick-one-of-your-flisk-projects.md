# 0005. Pick one of your Flisk projects

Status: accepted (2026-12-24)

## Context

flisk-sh/connectors ADR 0151 (accepted 2026-12-24) keeps a person's project once, in Flisk Platform, and lets Ship and then Analytics offer it next to their own field. Ship went first (flisk-sh/ship ADR 0034). Platform answers `project_list` and `project_add` to a signed call from `analytics` (flisk-sh/platform ADR 0010, and a key pair from flisk-sh/secrets).

## Decision

- **A pick next to the domain field.** "Pick one of your Flisk projects" lists the person's projects that have a website. Picking fills the domain field and nothing else. The list is asked once when the Add a website form opens, waits 2 seconds, is kept for 60 seconds in the Worker, and on any failure (no binding, no key, no GitHub id, no answer, a bad answer) the form is the ordinary one.
- **Without a key Analytics sends nothing** and works as before. `src/platform.js` is the only code that calls; it signs with `FS1_KEY_<time>` as `analytics` for one person and one action, with the GitHub id in `sub_id` (connectors ADR 0129 and 0136). Only a person signed in with GitHub is asked: an API key has no GitHub id.
- **An empty column.** `sites.project_id` (migration 0006). Nothing copies into it and nothing needs it.
- **An exact soft match.** A site says "This is your Flisk project X" when exactly one Flisk project has the same host, ignoring `www` and the path. Two matches or none: nothing is said.
- **The pointer is written only by a press**: "Link" on that line, or a project picked in the form when the person adds the website. A save never asks the platform and never waits for it: a picked project is written only if the list the form asked for when it opened has it and its website is the domain added. The server writes it only for the owner of the site. It is a pointer and never a right: the owner column still decides, and one domain still has one owner in all of Flisk.
- **"Save to my projects"** shows when the typed domain is not one of the person's Flisk projects. Only that button makes `project_add`. Analytics cannot edit or delete there.

## Alternatives

- **Copy the list into Analytics.** Two writers.
- **Write the pointer when the match is exact.** Rejected by 0151: a guess must never be written.
- **Ask on every page.** Each ask is a request of the shared daily limit.

## Consequences

- The binding `PLATFORM` makes Analytics and the platform call each other. Analytics deploys before the platform or the key is live with no change for people.
- One more request to the platform when the form or the sites page opens and the answer is older than 60 seconds in that Worker.

CREATE TABLE IF NOT EXISTS sites (
  domain  TEXT PRIMARY KEY,
  owner   TEXT NOT NULL,
  created INTEGER NOT NULL,
  -- The id of the Flisk project in flisk-sh/platform this site is, or NULL. A pointer only (migrations/0006).
  project_id TEXT
);
CREATE INDEX IF NOT EXISTS sites_owner ON sites (owner);

CREATE TABLE IF NOT EXISTS tokens (
  hash    TEXT PRIMARY KEY,
  owner   TEXT NOT NULL,
  label   TEXT NOT NULL,
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS tokens_owner ON tokens (owner);

-- Click map (src/clicks.js): one row per click, no visitor id. Read back only as counts by GET /api/clicks.
-- ph page height px, vw viewport width px, tag, sec nearest id (the section), href link target, cta data-cta name, txt first words of plain text.
-- A D1 made before these columns gets them from migrations/0001_heatmap.sql, which the deploy applies.
CREATE TABLE IF NOT EXISTS clicks (site TEXT NOT NULL, day TEXT NOT NULL, page TEXT NOT NULL, dev TEXT NOT NULL, x INTEGER NOT NULL, y INTEGER NOT NULL, kind TEXT NOT NULL, target TEXT NOT NULL DEFAULT '', ph INTEGER NOT NULL DEFAULT 0, vw INTEGER NOT NULL DEFAULT 0, tag TEXT NOT NULL DEFAULT '', sec TEXT NOT NULL DEFAULT '', href TEXT NOT NULL DEFAULT '', cta TEXT NOT NULL DEFAULT '', txt TEXT NOT NULL DEFAULT '');
CREATE INDEX IF NOT EXISTS clicks_page ON clicks (site, page, dev, day);
-- Clicks written per UTC day, for the CLICKS_PER_DAY cap.
CREATE TABLE IF NOT EXISTS click_days (day TEXT PRIMARY KEY, n INTEGER NOT NULL);
-- Scroll depth (src/clicks.js): page views per tenth of the page reached (depth 0, 10, .. 100), per day. No visitor id.
CREATE TABLE IF NOT EXISTS scrolls (site TEXT NOT NULL, day TEXT NOT NULL, page TEXT NOT NULL, dev TEXT NOT NULL, depth INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (site, day, page, dev, depth));
-- Owner visits recorded before the beacon dropped them (src/stats.js hiddenFilter): left out of every chart, list and log.
-- country and city as the log shows them, os as parseUa names it (macOS, Windows, iOS ...), before in epoch ms.
CREATE TABLE IF NOT EXISTS hidden_visits (owner TEXT NOT NULL, country TEXT NOT NULL, city TEXT NOT NULL, os TEXT NOT NULL, before INTEGER NOT NULL);
-- Owner marks (src/ingest.js markOwner): a keyed hash of IP and browser per signed-in owner per day, never the IP.
-- A beacon from a matching hash on the owner's site is dropped. Rows older than yesterday are deleted as new ones come.
CREATE TABLE IF NOT EXISTS owner_marks (day TEXT NOT NULL, key TEXT NOT NULL, owner TEXT NOT NULL, PRIMARY KEY (day, key));
-- The GitHub id behind a login name (docs/adr/0003-owners-are-known-by-github-id.md). A name can pass to someone else,
-- an id cannot. github_id is NULL where it could not be told whose the rows are.
CREATE TABLE IF NOT EXISTS people (login TEXT PRIMARY KEY, github_id INTEGER);
-- Removed sites (src/sites.js): the visit records stay in Analytics Engine for three months, so only the person who removed a
-- domain can add it again in that time. who is a keyed hash of their GitHub id, never a name.
CREATE TABLE IF NOT EXISTS removed_sites (domain TEXT PRIMARY KEY, who TEXT NOT NULL, removed INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS removed_sites_who ON removed_sites (who);
-- Topics from Search, Maps and Library (src/topics.js, docs/adr/0015). One row for a person, a topic and a day, with a code that is
-- different for each of them. The rows of a day are deleted when it is over: topic_days keeps the count, from five people on.
CREATE TABLE IF NOT EXISTS topic_people (day TEXT NOT NULL, site TEXT NOT NULL, topic TEXT NOT NULL, person TEXT NOT NULL, PRIMARY KEY (day, site, topic, person)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS topic_days (day TEXT NOT NULL, site TEXT NOT NULL, topic TEXT NOT NULL, people INTEGER NOT NULL, PRIMARY KEY (day, site, topic)) WITHOUT ROWID;
-- The weekly totals of the Flisk CLI (src/cli-count.js, docs/adr/0023): one row a week, kept. Two sums, nothing about a sender.
CREATE TABLE IF NOT EXISTS cli_weeks (week TEXT PRIMARY KEY, stacks INTEGER NOT NULL, computers INTEGER NOT NULL) WITHOUT ROWID;
-- The stage of every product (src/stage-days.js, docs/adr/0026): one row for a product and a day, kept. Sums only, nothing about a visitor.
CREATE TABLE IF NOT EXISTS stage_days (day TEXT NOT NULL, site TEXT NOT NULL, stage TEXT NOT NULL, people INTEGER, days INTEGER, holds INTEGER NOT NULL, PRIMARY KEY (day, site)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS team_people (login TEXT NOT NULL, team_id TEXT NOT NULL, team_name TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (login, team_id));
-- Which websites were sent to Flisk Traces on a day (src/usage-report.js).
CREATE TABLE IF NOT EXISTS usage_sent (day TEXT NOT NULL, site TEXT NOT NULL, PRIMARY KEY (day, site)) WITHOUT ROWID;

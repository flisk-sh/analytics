CREATE TABLE IF NOT EXISTS sites (
  domain  TEXT PRIMARY KEY,
  owner   TEXT NOT NULL,
  created INTEGER NOT NULL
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
-- OAuth for the MCP server (src/oauth.js). Hashes only. A code lives a minute and is deleted when used.
-- grant_id: one press of Allow. used: when a refresh token was exchanged (epoch ms, 0 = not yet).
CREATE TABLE IF NOT EXISTS oauth_codes (hash TEXT PRIMARY KEY, owner TEXT NOT NULL, app TEXT NOT NULL, client TEXT NOT NULL, redirect TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS oauth_tokens (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, grant_id TEXT NOT NULL, owner TEXT NOT NULL, app TEXT NOT NULL, client TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS oauth_tokens_grant ON oauth_tokens (grant_id);

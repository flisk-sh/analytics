-- The Flisk project (in flisk-sh/platform) a site is, or NULL. Only a pointer, written when the person presses "Link" or picks a project:
-- who owns a site is still decided by owner (flisk-sh/connectors ADR 0151, docs/adr/0005).
ALTER TABLE sites ADD COLUMN project_id TEXT;

-- Removed sites, held for three months: see removed_sites in schema.sql (docs/adr/0006-sign-in-is-open-with-limits.md).
CREATE TABLE IF NOT EXISTS removed_sites (domain TEXT PRIMARY KEY, who TEXT NOT NULL, removed INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS removed_sites_who ON removed_sites (who);

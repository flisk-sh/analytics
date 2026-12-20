-- Heatmap fields and scroll depth for a D1 made from an older schema.sql. The deploy applies it once
-- (scripts/d1-migrate.mjs).
ALTER TABLE clicks ADD COLUMN ph INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clicks ADD COLUMN vw INTEGER NOT NULL DEFAULT 0;
ALTER TABLE clicks ADD COLUMN tag TEXT NOT NULL DEFAULT '';
ALTER TABLE clicks ADD COLUMN sec TEXT NOT NULL DEFAULT '';
ALTER TABLE clicks ADD COLUMN href TEXT NOT NULL DEFAULT '';
ALTER TABLE clicks ADD COLUMN cta TEXT NOT NULL DEFAULT '';
ALTER TABLE clicks ADD COLUMN txt TEXT NOT NULL DEFAULT '';
CREATE TABLE IF NOT EXISTS scrolls (site TEXT NOT NULL, day TEXT NOT NULL, page TEXT NOT NULL, dev TEXT NOT NULL, depth INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (site, day, page, dev, depth));

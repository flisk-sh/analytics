-- The stage of every product (src/stage-days.js, docs/adr/0026): one row for a product and a day, kept. Sums only, nothing about a visitor.
CREATE TABLE IF NOT EXISTS stage_days (day TEXT NOT NULL, site TEXT NOT NULL, stage TEXT NOT NULL, people INTEGER, days INTEGER, holds INTEGER NOT NULL, PRIMARY KEY (day, site)) WITHOUT ROWID;

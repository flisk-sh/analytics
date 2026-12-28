-- The level of every product (src/level-days.js, docs/adr/0026): one row for a product and a day, kept. Sums only, nothing about a visitor.
CREATE TABLE IF NOT EXISTS level_days (day TEXT NOT NULL, site TEXT NOT NULL, level TEXT NOT NULL, people INTEGER, days INTEGER, holds INTEGER NOT NULL, PRIMARY KEY (day, site)) WITHOUT ROWID;

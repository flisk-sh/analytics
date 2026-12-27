-- The weekly totals of the Flisk CLI (src/cli-count.js, docs/adr/0023): one row a week, kept. Two sums, nothing about a sender.
CREATE TABLE IF NOT EXISTS cli_weeks (week TEXT PRIMARY KEY, stacks INTEGER NOT NULL, computers INTEGER NOT NULL) WITHOUT ROWID;

-- Owner visits recorded before the beacon dropped them: see hidden_visits in schema.sql.
CREATE TABLE IF NOT EXISTS hidden_visits (owner TEXT NOT NULL, country TEXT NOT NULL, city TEXT NOT NULL, os TEXT NOT NULL, before INTEGER NOT NULL);

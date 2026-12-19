-- Owner marks for the beacon: see owner_marks in schema.sql.
CREATE TABLE IF NOT EXISTS owner_marks (day TEXT NOT NULL, key TEXT NOT NULL, owner TEXT NOT NULL, PRIMARY KEY (day, key));

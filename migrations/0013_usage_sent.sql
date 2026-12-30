-- Which websites were sent to Flisk Traces on a day (src/usage-report.js), so that each is sent once.
CREATE TABLE IF NOT EXISTS usage_sent (day TEXT NOT NULL, site TEXT NOT NULL, PRIMARY KEY (day, site)) WITHOUT ROWID;

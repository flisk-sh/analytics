-- Topics from Search, Maps and Library (src/topics.js, docs/adr/0015). One row for a person, a topic and a day, with a code that is
-- different for each of them. The rows of a day are deleted when it is over: topic_days keeps the count, from five people on.
CREATE TABLE IF NOT EXISTS topic_people (day TEXT NOT NULL, site TEXT NOT NULL, topic TEXT NOT NULL, person TEXT NOT NULL, PRIMARY KEY (day, site, topic, person)) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS topic_days (day TEXT NOT NULL, site TEXT NOT NULL, topic TEXT NOT NULL, people INTEGER NOT NULL, PRIMARY KEY (day, site, topic)) WITHOUT ROWID;

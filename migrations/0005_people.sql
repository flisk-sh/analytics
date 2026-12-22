-- The GitHub id behind a login name (docs/adr/0003-owners-are-known-by-github-id.md). A name can pass to someone else,
-- an id cannot. github_id is NULL where it could not be told whose the rows are.
CREATE TABLE IF NOT EXISTS people (login TEXT PRIMARY KEY, github_id INTEGER);

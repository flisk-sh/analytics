-- OAuth for the MCP server (src/oauth.js): see oauth_codes and oauth_tokens in schema.sql.
CREATE TABLE IF NOT EXISTS oauth_codes (hash TEXT PRIMARY KEY, owner TEXT NOT NULL, app TEXT NOT NULL, client TEXT NOT NULL, redirect TEXT NOT NULL, challenge TEXT NOT NULL, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS oauth_tokens (hash TEXT PRIMARY KEY, kind TEXT NOT NULL, grant_id TEXT NOT NULL, owner TEXT NOT NULL, app TEXT NOT NULL, client TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, used INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS oauth_tokens_grant ON oauth_tokens (grant_id);

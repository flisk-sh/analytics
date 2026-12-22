# Owners are known by GitHub id

Rows name their owner by GitHub login. A login can pass to someone else; the numeric id cannot. To let people download
and delete their data (flisk-sh/connectors ADR 0136), each login gets its id in one table, `people(login, github_id)`.

The id is written at sign-in, and filled once for older logins, only where it is empty and only if the GitHub account is
older than the oldest row under that name. A signed-in person whose id differs from the stored one does not get the rows.
With no stored id, everything works as before. API keys, the MCP server and visit counting do not read the table.

## Considered options

- **A `github_id` column in `sites`, `tokens`, `owner_marks` and `hidden_visits`.** Rejected: four copies of one fact,
  every insert would change, visit counting included, and the fill would have to keep them in step.
- **Key the rows by id instead of login.** Rejected for now: it changes every query and the API keys at once.

## Consequences

- A session made before this change carries no id and is accepted until it expires (at most 7 days).
- A login whose account is newer than its rows, or that GitHub does not know, has no id. Its data is handled by hand.
- The cabinet reads one row of `people` on each signed-in request.

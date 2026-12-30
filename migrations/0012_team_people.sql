-- Who was in which team when Login last said so (src/teams.js). Login decides; this copy is for what cannot ask it on every
-- request: leaving a team's visits to its own sites out, and the limits of a team.
CREATE TABLE IF NOT EXISTS team_people (login TEXT NOT NULL, team_id TEXT NOT NULL, team_name TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY (login, team_id));

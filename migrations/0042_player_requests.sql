-- A short message from the developer to one player about one game ("Please test version alpha 25"). The app reads the pending ones of its own player (GET /requests), may decline
-- one (POST /requests/decline), and a vote or a report from that player for that game closes it as answered. Only the console writes them. The text is plain text, never interpreted.
-- Run once, after 0041: npx wrangler d1 execute gameport-votes --remote --file=migrations/0042_player_requests.sql
CREATE TABLE IF NOT EXISTS player_requests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  voter       TEXT    NOT NULL,
  app_id      INTEGER NOT NULL,
  text        TEXT    NOT NULL,
  created     TEXT    NOT NULL,
  expires     TEXT    NOT NULL,
  state       TEXT    NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'answered', 'declined', 'expired')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS player_requests_state ON player_requests (state, expires);
CREATE INDEX IF NOT EXISTS player_requests_voter ON player_requests (voter, app_id);
CREATE TABLE IF NOT EXISTS player_requests_test (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  voter       TEXT    NOT NULL,
  app_id      INTEGER NOT NULL,
  text        TEXT    NOT NULL,
  created     TEXT    NOT NULL,
  expires     TEXT    NOT NULL,
  state       TEXT    NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'answered', 'declined', 'expired')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS player_requests_test_state ON player_requests_test (state, expires);
CREATE INDEX IF NOT EXISTS player_requests_test_voter ON player_requests_test (voter, app_id);

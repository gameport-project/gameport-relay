-- The arguments a game was started with when a player answered, kept apart from the votes (they are not part of any vote, so the site, the totals and the history are unchanged), one line
-- per answer that says them (and one of source "unknown" for an answer that says none, from a player who has such a line for the game): args is the line of arguments (empty: no argument at all; "custom": the player typed their own, which are not sent) and source where they came from (player,
-- list, steam, none or unknown). Read by the console only. Adds two new tables and touches nothing else. Safe to run again.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0033_vote_launch.sql
-- In either order with the deploy of the relay: the relay drops the arguments while the tables are missing, and an older relay ignores them once they are there.
CREATE TABLE IF NOT EXISTS vote_launch (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  voted_at TEXT    NOT NULL,
  verdict  TEXT    NOT NULL,
  app      TEXT    NOT NULL,
  device   TEXT    NOT NULL,
  model    TEXT,
  args     TEXT    NOT NULL,
  source   TEXT    NOT NULL CHECK (source IN ('player', 'list', 'steam', 'none', 'unknown'))
);
CREATE INDEX IF NOT EXISTS vote_launch_game ON vote_launch (app_id, id);
CREATE INDEX IF NOT EXISTS vote_launch_player ON vote_launch (voter);
CREATE TABLE IF NOT EXISTS vote_launch_test (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  voted_at TEXT    NOT NULL,
  verdict  TEXT    NOT NULL,
  app      TEXT    NOT NULL,
  device   TEXT    NOT NULL,
  model    TEXT,
  args     TEXT    NOT NULL,
  source   TEXT    NOT NULL CHECK (source IN ('player', 'list', 'steam', 'none', 'unknown'))
);
CREATE INDEX IF NOT EXISTS vote_launch_test_game ON vote_launch_test (app_id, id);
CREATE INDEX IF NOT EXISTS vote_launch_test_player ON vote_launch_test (voter);

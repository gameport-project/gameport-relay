-- What the device and the game were like when a player answered, kept apart from the votes (it is not part of any vote, so the site, the totals and the history are unchanged): the
-- version of Android and of the system of the maker, the patch the game carried, the free space and the memory of the device, the settings the player changed for the game, and how long
-- the last run lasted. One line for each player and game, renewed by the next answer. Read by the console only. Adds two new tables and touches nothing else. Safe to run again.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0037_vote_context.sql
-- In either order with the deploy of the relay: the relay drops the context while the tables are missing, and an older relay ignores it once they are there.
CREATE TABLE IF NOT EXISTS vote_context (
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  os       TEXT,     -- the version of Android
  sdk      INTEGER,  -- its API level
  os_build TEXT,     -- the system of the maker (PICO OS 5.13.8, a Horizon OS build)
  patch    INTEGER,  -- the patch number the game carried
  up_to_date INTEGER, -- 1 when that is the patch of the GamePort that answered, 0 when it is older
  free_mb  INTEGER,  -- the free space of the device, rounded down
  ram_mb   INTEGER,  -- the memory of the device, rounded
  hz       INTEGER,  -- the refresh rate the player chose for the game, 0 for none
  cpu      INTEGER,  -- the CPU level the player chose, -1 for none
  gpu      INTEGER,  -- the GPU level the player chose, -1 for none
  run_s    INTEGER,  -- how long the last run lasted, in seconds
  updated  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter)
);
CREATE TABLE IF NOT EXISTS vote_context_test (
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  os       TEXT,
  sdk      INTEGER,
  os_build TEXT,
  patch    INTEGER,
  up_to_date INTEGER,
  free_mb  INTEGER,
  ram_mb   INTEGER,
  hz       INTEGER,
  cpu      INTEGER,
  gpu      INTEGER,
  run_s    INTEGER,
  updated  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter)
);

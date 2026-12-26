-- The runs where Valve's own Steam client, turned on by the player for a game, did not connect (POST /official-client). One line for a device, a game, a build of the client and a day:
-- `once` is the salted hash of a number the app makes for one day and one build, so a device is counted once and cannot be followed to the next day nor tied to its votes. `uncertain` is 1
-- when the game's process only ended right after the client started. `official_client_alerts` holds the alerts already sent, one for a build and a day.
-- The key starts with the day: the count of an alert, the list of the console and the removal of the old lines all read a range of it. Safe to run again.
-- Run once, before deploying the relay that uses it: npx wrangler d1 execute gameport-votes --remote --file=migrations/0048_official_client.sql
CREATE TABLE IF NOT EXISTS official_client_failures (
  day       TEXT    NOT NULL,
  build     TEXT    NOT NULL,
  uncertain INTEGER NOT NULL,
  once      TEXT    NOT NULL,
  app_id    INTEGER NOT NULL,
  reason    TEXT    NOT NULL,
  result    INTEGER NOT NULL,
  app       TEXT    NOT NULL,
  device    TEXT    NOT NULL,
  model     TEXT,
  codename  TEXT,
  PRIMARY KEY (day, build, uncertain, once, app_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS official_client_failures_test (
  day       TEXT    NOT NULL,
  build     TEXT    NOT NULL,
  uncertain INTEGER NOT NULL,
  once      TEXT    NOT NULL,
  app_id    INTEGER NOT NULL,
  reason    TEXT    NOT NULL,
  result    INTEGER NOT NULL,
  app       TEXT    NOT NULL,
  device    TEXT    NOT NULL,
  model     TEXT,
  codename  TEXT,
  PRIMARY KEY (day, build, uncertain, once, app_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS official_client_alerts (
  env   TEXT NOT NULL,
  day   TEXT NOT NULL,
  build TEXT NOT NULL,
  PRIMARY KEY (env, day, build)
) WITHOUT ROWID;

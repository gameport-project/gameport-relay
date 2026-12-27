-- The engine a game is made with and its version. Two places, both read by the console only:
-- `game_engines` holds what the reports show, one line for a game, a build of the game and a version of the engine: a game changes engine version with an update, so nothing is overwritten.
-- `build` is the version name of the game, empty when it is not known; `version` is empty when only the engine is known; `first_seen` and `last_seen` are days (UTC). Nothing about a player.
-- `vote_history.engine` holds what an answer says ("unreal 5.8.4"), on the line of the answer: different players are counted from there, and nothing more is kept about them.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0050_game_engines.sql
-- In either order with the deploy of the relay: while this is missing, the relay keeps nothing of it and loses no vote nor report.
ALTER TABLE vote_history ADD COLUMN engine TEXT;
ALTER TABLE vote_history_test ADD COLUMN engine TEXT;
CREATE TABLE game_engines (
  app_id     INTEGER NOT NULL,
  build      TEXT    NOT NULL,
  engine     TEXT    NOT NULL,
  version    TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, build, engine, version)
) WITHOUT ROWID;
CREATE TABLE game_engines_test (
  app_id     INTEGER NOT NULL,
  build      TEXT    NOT NULL,
  engine     TEXT    NOT NULL,
  version    TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, build, engine, version)
) WITHOUT ROWID;

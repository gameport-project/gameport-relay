-- Which of Steam's own online functions the reports show, one line for a player, a game, a build of the game and a function (lobby, sockets, p2p). Read by the console only.
-- `voter` is the short salted hash the answers and the reports already hold: it is what counts once a player who answered and sent a report. It is emptied when the report is gone (too old, or removed), and the lines stay without it.
-- `build` is the version name of the game in the report, empty when it is not known: nothing is written on an answer, which may be about another version.
-- Only a yes is kept, never a no. `first_seen` and `last_seen` are days (UTC).
-- Run it with: npx wrangler d1 execute gameport-votes --remote --file=migrations/0051_steam_online_reports.sql (running it again changes nothing)
-- In either order with the deploy of the relay: while this is missing, the relay keeps nothing of it, tells what the answers say, and loses no vote nor report.
CREATE TABLE IF NOT EXISTS steam_online_reports (
  app_id     INTEGER NOT NULL,
  voter      TEXT    NOT NULL,
  build      TEXT    NOT NULL,
  code       TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter, build, code)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS steam_online_reports_test (
  app_id     INTEGER NOT NULL,
  voter      TEXT    NOT NULL,
  build      TEXT    NOT NULL,
  code       TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter, build, code)
) WITHOUT ROWID;
-- Only the answers that name an engine (migration 0050), which are few: the console reads them without going through the whole history.
CREATE INDEX IF NOT EXISTS vote_history_engine ON vote_history (app_id) WHERE engine IS NOT NULL;
CREATE INDEX IF NOT EXISTS vote_history_test_engine ON vote_history_test (app_id) WHERE engine IS NOT NULL;

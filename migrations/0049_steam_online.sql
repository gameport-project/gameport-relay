-- Which of Steam's own online functions the game used in the run an answer is about ("lobby,sockets,p2p"): only what was seen, NULL when nothing was seen or the app did not say. Never a no.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0049_steam_online.sql
-- In either order with the deploy of the relay: the relay leaves the column out while it is missing.
ALTER TABLE vote_history ADD COLUMN steam_online TEXT;
ALTER TABLE vote_history_test ADD COLUMN steam_online TEXT;
-- Only the lines that say something, which are few: the home counts them without reading the whole history.
CREATE INDEX vote_history_steam_online ON vote_history (app_id) WHERE steam_online IS NOT NULL;
CREATE INDEX vote_history_test_steam_online ON vote_history_test (app_id) WHERE steam_online IS NOT NULL;

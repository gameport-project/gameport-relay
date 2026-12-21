-- The summary of every game is the heaviest read of the database (a dozen scans of the whole history), asked by every page of the console and the site. It is now kept as one row
-- per set of answers ("votes", "votes_test") and emptied by the relay after every write, so a read costs one row. Safe to run again.
-- Run once, before deploying the relay that uses it: npx wrangler d1 execute gameport-votes --remote --file=migrations/0044_summary_cache.sql
CREATE TABLE IF NOT EXISTS summary_cache (name TEXT PRIMARY KEY, body TEXT NOT NULL, headers TEXT NOT NULL, built INTEGER NOT NULL);

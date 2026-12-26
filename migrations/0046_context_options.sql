-- The compatibility options in effect for the game at the answer ("recenter:on,passthrough:auto"): empty for none, NULL when the app did not say. Read by the console only.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0046_context_options.sql
-- In either order with the deploy of the relay: the relay leaves the column out while it is missing.
ALTER TABLE vote_context ADD COLUMN options TEXT;
ALTER TABLE vote_context_test ADD COLUMN options TEXT;

-- Whether the game of a run uses space warp: it hands over half of the frames the screen shows, so its frame rate is read against half of the rate asked for. 1 when it does, empty otherwise.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0038_run_space_warp.sql
-- In either order with the deploy of the relay: the relay leaves the column out while it is missing.
ALTER TABLE run_figures ADD COLUMN space_warp INTEGER;
ALTER TABLE run_figures_test ADD COLUMN space_warp INTEGER;

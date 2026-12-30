-- The Vulkan driver a game ran with: one of the drivers GamePort carries or the device's own, its version, the one the player chose and whether the game was started without it. In the
-- context of an answer (read by the console only) and in the measures of a run. Adds columns and touches nothing else.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0053_graphics_driver.sql
-- In either order with the deploy of the relay: the relay leaves the columns out while they are missing, and an older relay ignores what the app says of the driver.
ALTER TABLE vote_context ADD COLUMN driver TEXT;
ALTER TABLE vote_context ADD COLUMN driver_version TEXT;
ALTER TABLE vote_context ADD COLUMN driver_asked TEXT;
ALTER TABLE vote_context ADD COLUMN driver_reverted INTEGER;
ALTER TABLE vote_context_test ADD COLUMN driver TEXT;
ALTER TABLE vote_context_test ADD COLUMN driver_version TEXT;
ALTER TABLE vote_context_test ADD COLUMN driver_asked TEXT;
ALTER TABLE vote_context_test ADD COLUMN driver_reverted INTEGER;
ALTER TABLE run_figures ADD COLUMN driver TEXT;
ALTER TABLE run_figures ADD COLUMN driver_version TEXT;
ALTER TABLE run_figures_test ADD COLUMN driver TEXT;
ALTER TABLE run_figures_test ADD COLUMN driver_version TEXT;

-- The sharpening a player asked for a game, with what a run measured: off, on, low, medium, high, or stopped (GamePort turned its own off in that game).
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0034_run_sharpening.sql
-- In either order with the deploy of the relay: the relay leaves the column out while it is missing.
ALTER TABLE run_figures ADD COLUMN sharpening TEXT;
ALTER TABLE run_figures_test ADD COLUMN sharpening TEXT;

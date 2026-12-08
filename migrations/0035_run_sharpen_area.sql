-- The part of the view GamePort's own sharpening covered in a run, as a percentage; empty where it did not sharpen.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0035_run_sharpen_area.sql
-- In either order with the deploy of the relay: the relay leaves the column out while it is missing.
ALTER TABLE run_figures ADD COLUMN sharpen_area INTEGER;
ALTER TABLE run_figures_test ADD COLUMN sharpen_area INTEGER;

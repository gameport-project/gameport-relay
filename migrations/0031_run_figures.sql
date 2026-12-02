-- What a run measured, sent with an answer when the player agrees to share how steadily the game ran: the size of the image the game drew and the one GamePort asked for, the frame rate,
-- the memory, how long the start took, and what kind of device it ran on (chip, memory, system build). One line per answer, in a table of its own that only the developer reads (console
-- route /admin/run-figures): it is not part of any vote, so the site and the totals are unchanged. Nothing in it says who played or what.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0031_run_figures.sql
-- In either order with the deploy of the relay: the relay drops the figures while the tables are missing, and an older relay ignores them once they are there.
CREATE TABLE IF NOT EXISTS run_figures (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id INTEGER NOT NULL,
  voter TEXT NOT NULL,
  voted_at TEXT NOT NULL,
  verdict TEXT NOT NULL,
  app TEXT NOT NULL,
  device TEXT NOT NULL,
  model TEXT,
  soc TEXT,
  ram_mb INTEGER,
  os_build TEXT,
  size_mode TEXT,
  size_percent INTEGER,
  drawn_w INTEGER, drawn_h INTEGER,
  given_w INTEGER, given_h INTEGER,
  recommended_w INTEGER, recommended_h INTEGER,
  fps_median INTEGER, fps_low INTEGER, fps_target INTEGER, fps_samples INTEGER,
  slowest_stretch INTEGER,
  peak_mb INTEGER, min_free_mb INTEGER,
  startup_s INTEGER,
  run_seconds INTEGER
);
CREATE INDEX IF NOT EXISTS run_figures_game ON run_figures (app_id, id);
CREATE TABLE IF NOT EXISTS run_figures_test (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id INTEGER NOT NULL,
  voter TEXT NOT NULL,
  voted_at TEXT NOT NULL,
  verdict TEXT NOT NULL,
  app TEXT NOT NULL,
  device TEXT NOT NULL,
  model TEXT,
  soc TEXT,
  ram_mb INTEGER,
  os_build TEXT,
  size_mode TEXT,
  size_percent INTEGER,
  drawn_w INTEGER, drawn_h INTEGER,
  given_w INTEGER, given_h INTEGER,
  recommended_w INTEGER, recommended_h INTEGER,
  fps_median INTEGER, fps_low INTEGER, fps_target INTEGER, fps_samples INTEGER,
  slowest_stretch INTEGER,
  peak_mb INTEGER, min_free_mb INTEGER,
  startup_s INTEGER,
  run_seconds INTEGER
);
CREATE INDEX IF NOT EXISTS run_figures_test_game ON run_figures_test (app_id, id);

-- The Samsung XR headsets (Galaxy XR, model SM-I610) have their own kind of device, "samsung". Moves the lines kept as "other" with that model, in every table that holds a model.
-- Reports, libraries and controller feedback hold no model: they are left as they are. Running it again changes nothing.
-- Run once, after 0044, and after deploying the relay that knows the kind: npx wrangler d1 execute gameport-votes --remote --file=migrations/0045_samsung_kind.sql
UPDATE vote_history SET device = 'samsung' WHERE device = 'other' AND model = 'SM-I610';
UPDATE vote_history_test SET device = 'samsung' WHERE device = 'other' AND model = 'SM-I610';
UPDATE run_figures SET device = 'samsung' WHERE device = 'other' AND model = 'SM-I610';
UPDATE run_figures_test SET device = 'samsung' WHERE device = 'other' AND model = 'SM-I610';
UPDATE vote_launch SET device = 'samsung' WHERE device = 'other' AND model = 'SM-I610';
UPDATE vote_launch_test SET device = 'samsung' WHERE device = 'other' AND model = 'SM-I610';
-- The summary kept in the database was computed with the old kind: it is made again at the next read.
DELETE FROM summary_cache;

-- An answer "does not work" whose only problem is the controls ("no_controls", and its details) is the same thing as "works, but not the controls": the relay now says it so when it receives
-- one, and this makes the answers kept before say it too, so the site, the console and the app read the same thing. Only the verdict changes; the problem stays.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0043_controls_only_is_works.sql
-- The test set has its own copy below.
UPDATE vote_history SET verdict = 'works', offline = 0
WHERE verdict = 'fails' AND issues LIKE '%no_controls%'
  AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(issues, 'controls_nothing', ''), 'controls_button', ''), 'controls_hands', ''), 'no_controls', ''), ',', '') = '';
UPDATE vote_history_test SET verdict = 'works', offline = 0
WHERE verdict = 'fails' AND issues LIKE '%no_controls%'
  AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(issues, 'controls_nothing', ''), 'controls_button', ''), 'controls_hands', ''), 'no_controls', ''), ',', '') = '';

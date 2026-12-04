-- What an answer says of a game besides its verdict, kept apart from the votes (it is not part of any vote, so the site, the totals and the history are unchanged): for now whether the game
-- carries Valve's Unreal plugin for the Steam Frame and whether GamePort offered it the plugin's extensions (frame_plugin 1 = offered, 0 = carried and not offered). One line for each
-- player and game, renewed by the next answer. Read by the developer only, to tell whether a problem comes with the plugin on or off.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0032_vote_features.sql
-- In either order with the deploy of the relay: the relay drops the flag while the tables are missing, and an older relay ignores it once they are there.
CREATE TABLE IF NOT EXISTS vote_features (
  app_id       INTEGER NOT NULL,
  voter        TEXT    NOT NULL,
  frame_plugin INTEGER NOT NULL CHECK (frame_plugin IN (0, 1)),
  updated      TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter)
);
CREATE TABLE IF NOT EXISTS vote_features_test (
  app_id       INTEGER NOT NULL,
  voter        TEXT    NOT NULL,
  frame_plugin INTEGER NOT NULL CHECK (frame_plugin IN (0, 1)),
  updated      TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter)
);

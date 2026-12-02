-- The messages the developer shows on the page of a game, apart from the compatibility of the game: a game with a message is neither incompatible nor flagged. Each line is one
-- message for one game: its tone (warning: in orange, something to do or to know first; info: said without alarm), the devices it holds for (empty: every device; else the kinds
-- quest, pico, phone, tablet, other and model names, comma-separated), and its title and text in each language. The app says it when the game is started until the player presses
-- "Understood", and keeps it on the game's page. Changing the id of a message shows it again to everyone; changing its words does not.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0030_game_notices.sql
CREATE TABLE IF NOT EXISTS game_notices (
  app_id   INTEGER NOT NULL,
  id       TEXT NOT NULL,
  name     TEXT NOT NULL,
  tone     TEXT NOT NULL DEFAULT 'warning',
  devices  TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  text_en  TEXT NOT NULL,
  text_fr  TEXT NOT NULL,
  updated  TEXT NOT NULL,
  PRIMARY KEY (app_id, id)
);
CREATE TABLE IF NOT EXISTS game_notices_test (
  app_id   INTEGER NOT NULL,
  id       TEXT NOT NULL,
  name     TEXT NOT NULL,
  tone     TEXT NOT NULL DEFAULT 'warning',
  devices  TEXT NOT NULL DEFAULT '',
  title_en TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  text_en  TEXT NOT NULL,
  text_fr  TEXT NOT NULL,
  updated  TEXT NOT NULL,
  PRIMARY KEY (app_id, id)
);

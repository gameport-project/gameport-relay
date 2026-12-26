-- The files of a game that a player chose to send with a report (migration 0047): the bytes are in the R2 bucket (`object` is their key there), the lines here say which game, which version of
-- GamePort and which files. Several sendings of one player for one game are kept apart. Each is removed after a week.
CREATE TABLE IF NOT EXISTS game_files (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  app     TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  size    INTEGER NOT NULL,
  names   TEXT    NOT NULL,
  object  TEXT    NOT NULL UNIQUE,
  handled TEXT,
  updated TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS game_files_test (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  app     TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  size    INTEGER NOT NULL,
  names   TEXT    NOT NULL,
  object  TEXT    NOT NULL UNIQUE,
  handled TEXT,
  updated TEXT    NOT NULL
);
-- The sendings under way: never listed, forgotten after a day. `token` is the hash of the secret the app was given, `upload` the name R2 gave the upload, `started` in milliseconds.
CREATE TABLE IF NOT EXISTS game_file_uploads (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  env     TEXT    NOT NULL,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  app     TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  discord TEXT    NOT NULL,
  names   TEXT    NOT NULL,
  object  TEXT    NOT NULL,
  upload  TEXT    NOT NULL,
  token   TEXT    NOT NULL,
  started INTEGER NOT NULL,
  done    INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS game_file_upload_parts (
  upload_id INTEGER NOT NULL,
  seq       INTEGER NOT NULL,
  etag      TEXT    NOT NULL,
  size      INTEGER NOT NULL,
  PRIMARY KEY (upload_id, seq)
);

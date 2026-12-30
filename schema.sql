-- Every answer a player gave about a game, oldest first: a player who changes their mind adds a line, so what the reports said at each version of GamePort is kept. What is read
-- is the view `votes` below, the last line of each player and game: the totals, the console, the site and the app all read it, so a player counts once, with the last answer.
CREATE TABLE IF NOT EXISTS vote_history (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,  -- a short salted hash, never the id the app keeps
  verdict TEXT    NOT NULL CHECK (verdict IN ('works', 'offline_only', 'fails')),
  app     TEXT    NOT NULL,  -- the version of GamePort
  game    TEXT,              -- the build of the game, when the app knows it
  device  TEXT    NOT NULL,  -- quest, pico, samsung, phone, tablet or other
  offline INTEGER NOT NULL DEFAULT 0,  -- 1 when it worked with GamePort's offline mode on, which only a vote that says "works" can carry
  updated TEXT    NOT NULL,  -- the day, YYYY-MM-DD: no finer than that
  fixed   TEXT,              -- the day the problem was solved: from then on the vote counts as "works", whatever its answer; empty while it is not fixed
  fixed_in TEXT,             -- where it was solved, free text (a version of GamePort); only for the developer
  voted_at TEXT,             -- when the relay saved the vote, UTC, rounded down to the hour (YYYY-MM-DDTHH:00:00Z): only for the developer's console; empty for the votes saved before it existed
  issues  TEXT,              -- what the player ticked as going wrong, codes from a fixed list joined by commas (no_sound,slow); empty for "works" and for a player who ticked nothing
  model   TEXT,              -- what the device calls itself (Build.MODEL, a short plain name): the kind of device above stays the family; empty for the votes saved before it existed
  codename TEXT,             -- the codename of the device (Build.DEVICE), same rules
  engine TEXT,               -- the engine of the game and its version as the answer says them ("unreal 5.8.4"); empty when it does not
  report_state TEXT,         -- what became of the report the app sent just before the answer: sent, waiting, refused or none; empty for the answers saved before it existed, and for "it worked"
  perf_seconds INTEGER,      -- seconds of play the hook could measure (session in focus, after its first minute): at least 180, else empty; sent only with the player's agreement
  perf_held INTEGER,         -- how many of those seconds reached the frame rate the screen asked for with few old frames shown again
  perf_target INTEGER,       -- that frame rate (72, 90, 120)
  first_day TEXT,            -- the day this line began (YYYY-MM-DD, UTC); `updated` moves forward when the same answer is renewed, this one does not; empty for the lines made before it existed (then `updated` stands in)
  steam_online TEXT          -- which of Steam's online functions the game was seen using in the run the answer is about (lobby, sockets, p2p, joined by commas); empty when none was seen or nothing was said, never a no (migration 0049)
);
CREATE INDEX IF NOT EXISTS vote_history_player ON vote_history (app_id, voter, id);
CREATE INDEX IF NOT EXISTS vote_history_steam_online ON vote_history (app_id) WHERE steam_online IS NOT NULL;
CREATE INDEX IF NOT EXISTS vote_history_engine ON vote_history (app_id) WHERE engine IS NOT NULL;
CREATE VIEW IF NOT EXISTS votes AS SELECT app_id, voter, verdict, app, game, device, offline, updated, fixed, fixed_in, voted_at, issues, model, codename, report_state, perf_seconds, perf_held, perf_target FROM vote_history WHERE id IN (SELECT MAX(id) FROM vote_history GROUP BY app_id, voter);

-- The same for the test builds of the app (the /test routes): what they send never reaches the real totals.
CREATE TABLE IF NOT EXISTS vote_history_test (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,  -- a short salted hash, never the id the app keeps
  verdict TEXT    NOT NULL CHECK (verdict IN ('works', 'offline_only', 'fails')),
  app     TEXT    NOT NULL,  -- the version of GamePort
  game    TEXT,              -- the build of the game, when the app knows it
  device  TEXT    NOT NULL,  -- quest, pico, samsung, phone, tablet or other
  offline INTEGER NOT NULL DEFAULT 0,  -- 1 when it worked with GamePort's offline mode on, which only a vote that says "works" can carry
  updated TEXT    NOT NULL,  -- the day, YYYY-MM-DD: no finer than that
  fixed   TEXT,              -- the day the problem was solved: from then on the vote counts as "works", whatever its answer; empty while it is not fixed
  fixed_in TEXT,             -- where it was solved, free text (a version of GamePort); only for the developer
  voted_at TEXT,             -- when the relay saved the vote, UTC, rounded down to the hour (YYYY-MM-DDTHH:00:00Z): only for the developer's console; empty for the votes saved before it existed
  issues  TEXT,              -- what the player ticked as going wrong, codes from a fixed list joined by commas (no_sound,slow); empty for "works" and for a player who ticked nothing
  model   TEXT,              -- what the device calls itself (Build.MODEL, a short plain name): the kind of device above stays the family; empty for the votes saved before it existed
  codename TEXT,             -- the codename of the device (Build.DEVICE), same rules
  engine TEXT,               -- the engine of the game and its version as the answer says them ("unreal 5.8.4"); empty when it does not
  report_state TEXT,         -- what became of the report the app sent just before the answer: sent, waiting, refused or none; empty for the answers saved before it existed, and for "it worked"
  perf_seconds INTEGER,      -- seconds of play the hook could measure (session in focus, after its first minute): at least 180, else empty; sent only with the player's agreement
  perf_held INTEGER,         -- how many of those seconds reached the frame rate the screen asked for with few old frames shown again
  perf_target INTEGER,       -- that frame rate (72, 90, 120)
  first_day TEXT,            -- the day this line began (YYYY-MM-DD, UTC); `updated` moves forward when the same answer is renewed, this one does not; empty for the lines made before it existed (then `updated` stands in)
  steam_online TEXT          -- which of Steam's online functions the game was seen using in the run the answer is about (lobby, sockets, p2p, joined by commas); empty when none was seen or nothing was said, never a no (migration 0049)
);
CREATE INDEX IF NOT EXISTS vote_history_test_player ON vote_history_test (app_id, voter, id);
CREATE INDEX IF NOT EXISTS vote_history_test_steam_online ON vote_history_test (app_id) WHERE steam_online IS NOT NULL;
CREATE INDEX IF NOT EXISTS vote_history_test_engine ON vote_history_test (app_id) WHERE engine IS NOT NULL;
CREATE VIEW IF NOT EXISTS votes_test AS SELECT app_id, voter, verdict, app, game, device, offline, updated, fixed, fixed_in, voted_at, issues, model, codename, report_state, perf_seconds, perf_held, perf_target FROM vote_history_test WHERE id IN (SELECT MAX(id) FROM vote_history_test GROUP BY app_id, voter);

-- The technical report a player's app sends after "it did not work" (a zip of facts and logs, redacted by the app). One per player and per game: a
-- new one replaces the old. The zip is kept as base64 text. Rows older than 30 days are removed each time a report arrives.
CREATE TABLE IF NOT EXISTS reports (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,  -- the same short salted hash as in votes
  app     TEXT    NOT NULL,  -- the version of GamePort
  device  TEXT    NOT NULL,  -- quest, pico, samsung, phone, tablet or other
  size    INTEGER NOT NULL,  -- bytes of the zip
  data    TEXT    NOT NULL,  -- the zip, base64; empty for a large one, whose parts are in report_parts
  updated TEXT    NOT NULL,  -- the moment it came, YYYY-MM-DDTHH:MM:00Z (UTC); a line from before holds the day alone
  handled TEXT,              -- the day the developer dealt with it (the day its zip was first taken, or marked by hand); empty while it waits. A new report from the same player starts again as not handled
  finding TEXT,              -- the code of the main finding of the analysis made when the report arrived (migration 0041)
  fingerprint TEXT,          -- a short signature that groups the same bug across players
  UNIQUE (app_id, voter)
);

-- The same table for the test builds of the app (the /test routes).
CREATE TABLE IF NOT EXISTS reports_test (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  app     TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  size    INTEGER NOT NULL,
  data    TEXT    NOT NULL,
  updated TEXT    NOT NULL,
  handled TEXT,
  finding TEXT,
  fingerprint TEXT,
  UNIQUE (app_id, voter)
);

-- Why a game cannot run through GamePort: one row per reason, with its title and its explanation in each language. Many games share a reason. Only the
-- developer writes here (the console); the app and the site read it with the list of games (the /incompatible routes), so nothing is typed per game.
CREATE TABLE IF NOT EXISTS incompatible_reasons (
  id       TEXT PRIMARY KEY,  -- a short word, e.g. anti-tamper
  kind     TEXT NOT NULL DEFAULT 'blocks', -- blocks: the game cannot run; warns: it runs and the player is told (e.g. it may close on its own)
  title_en TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  text_en  TEXT NOT NULL,
  text_fr  TEXT NOT NULL
);

-- The games confirmed as incompatible, each with the reason it is on the list for. Taking a game out, once it works, shows at once everywhere.
CREATE TABLE IF NOT EXISTS incompatible (
  app_id  INTEGER NOT NULL,
  name    TEXT NOT NULL,
  reason  TEXT NOT NULL,    -- an id of incompatible_reasons; a game can have several, each with its own devices
  devices TEXT NOT NULL DEFAULT '', -- empty: incompatible on every device; else the kinds (quest, pico, samsung, phone, tablet, other) and model names it is limited to, comma-separated
  updated TEXT NOT NULL,    -- the day, YYYY-MM-DD
  PRIMARY KEY (app_id, reason)
);

-- The same two tables for the test builds of the app (the /test routes).
CREATE TABLE IF NOT EXISTS incompatible_reasons_test (
  id       TEXT PRIMARY KEY,
  kind     TEXT NOT NULL DEFAULT 'blocks',
  title_en TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  text_en  TEXT NOT NULL,
  text_fr  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS incompatible_test (
  app_id  INTEGER NOT NULL,
  name    TEXT NOT NULL,
  reason  TEXT NOT NULL,
  devices TEXT NOT NULL DEFAULT '',
  updated TEXT NOT NULL,
  PRIMARY KEY (app_id, reason)
);

-- The messages shown on the page of a game, apart from its compatibility (see migration 0030), for the real set and the test one.
CREATE TABLE IF NOT EXISTS game_notices (
  app_id   INTEGER NOT NULL,
  id       TEXT NOT NULL,           -- the message: changing it shows it again to everyone, changing its words does not
  name     TEXT NOT NULL,
  tone     TEXT NOT NULL DEFAULT 'warning', -- warning: in orange, something to do or to know first; info: said without alarm
  devices  TEXT NOT NULL DEFAULT '', -- empty: every device; else the kinds (quest, pico, samsung, phone, tablet, other) and model names it holds for, comma-separated
  title_en TEXT NOT NULL,
  title_fr TEXT NOT NULL,
  text_en  TEXT NOT NULL,
  text_fr  TEXT NOT NULL,
  updated  TEXT NOT NULL,           -- the day, YYYY-MM-DD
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

-- What the developer's console has already shown: one row per list ('votes-prod', 'votes-test', 'games'), with the hour (or, for the games, the day) of the last time
-- the news were opened. Only the console reads and writes it.
CREATE TABLE IF NOT EXISTS console_seen (
  name TEXT PRIMARY KEY,
  at   TEXT NOT NULL
);

-- The name the developer gives to a player (a Discord name, say) to recognise them in the console: one per hashed player, for the real set and for the test one. It is typed
-- in the console, stays in this database, and is never sent anywhere; the app and the site know nothing of it.
CREATE TABLE IF NOT EXISTS player_labels (
  voter   TEXT PRIMARY KEY,  -- the same short salted hash as in votes
  label   TEXT NOT NULL,
  updated TEXT NOT NULL      -- the day, YYYY-MM-DD
);

CREATE TABLE IF NOT EXISTS player_labels_test (
  voter   TEXT PRIMARY KEY,
  label   TEXT NOT NULL,
  updated TEXT NOT NULL
);

-- The Discord name a player chose to type in the app, to talk about their answers on the project's Discord: one per hashed player (not per game), renewed by every answer that carries one.
-- Only the console reads it (it shows it as the player's name when the developer gave none); the site, the totals and every public route never do.
CREATE TABLE IF NOT EXISTS player_contacts (
  voter   TEXT PRIMARY KEY,  -- the same short salted hash as in votes
  discord TEXT NOT NULL,     -- typed by the player, cleaned, not checked
  updated TEXT NOT NULL      -- the day, YYYY-MM-DD
);

CREATE TABLE IF NOT EXISTS player_contacts_test (
  voter   TEXT PRIMARY KEY,
  discord TEXT NOT NULL,
  updated TEXT NOT NULL
);

-- A report of more than 600 000 bytes is cut into parts, each stored as base64 in a row of its own (a row holds 2 MB at most); its row in reports then has an empty data.
CREATE TABLE IF NOT EXISTS report_parts (
  report_id INTEGER NOT NULL,  -- the id of the report in reports
  seq       INTEGER NOT NULL,  -- 0, 1, 2... the order of the parts
  data      TEXT    NOT NULL,
  PRIMARY KEY (report_id, seq)
);

CREATE TABLE IF NOT EXISTS report_parts_test (
  report_id INTEGER NOT NULL,
  seq       INTEGER NOT NULL,
  data      TEXT    NOT NULL,
  PRIMARY KEY (report_id, seq)
);

-- What the developer tells the app about a game, from the console: one row for each game and setting (for now only `passthrough`, with the value `on`: the game declares the headset's
-- passthrough, which the app does for the games on this list when the player left the choice on automatic). The app reads them on a public route, so a game added here is so for everyone.
CREATE TABLE IF NOT EXISTS game_defaults (
  app_id  INTEGER NOT NULL,
  setting TEXT    NOT NULL,
  value   TEXT    NOT NULL,
  updated TEXT    NOT NULL,  -- the day, YYYY-MM-DD
  PRIMARY KEY (app_id, setting)
);

CREATE TABLE IF NOT EXISTS game_defaults_test (
  app_id  INTEGER NOT NULL,
  setting TEXT    NOT NULL,
  value   TEXT    NOT NULL,
  updated TEXT    NOT NULL,
  PRIMARY KEY (app_id, setting)
);

-- The libraries of a game that a player chose to send with a report: the same shape as the reports, in tables of their own (see migration 0028).
CREATE TABLE IF NOT EXISTS libraries (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  app     TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  size    INTEGER NOT NULL,
  data    TEXT    NOT NULL,
  updated TEXT    NOT NULL,
  handled TEXT,
  UNIQUE (app_id, voter)
);
CREATE TABLE IF NOT EXISTS libraries_test (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  app     TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  size    INTEGER NOT NULL,
  data    TEXT    NOT NULL,
  updated TEXT    NOT NULL,
  handled TEXT,
  UNIQUE (app_id, voter)
);
CREATE TABLE IF NOT EXISTS library_parts (
  report_id INTEGER NOT NULL,
  seq       INTEGER NOT NULL,
  data      TEXT    NOT NULL,
  PRIMARY KEY (report_id, seq)
);
CREATE TABLE IF NOT EXISTS library_parts_test (
  report_id INTEGER NOT NULL,
  seq       INTEGER NOT NULL,
  data      TEXT    NOT NULL,
  PRIMARY KEY (report_id, seq)
);

-- The feedback of players on the controllers of a game (migration 0029): the current line of each player, game and family of device (the last send replaces the one before), and every send in the history.
CREATE TABLE IF NOT EXISTS controller_feedback (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,  -- a short salted hash, never the id the app keeps
  device  TEXT    NOT NULL,  -- quest, pico, samsung, phone, tablet or other
  mapping TEXT    NOT NULL,  -- the effective split of the game's commands over the device's buttons, in the form the app writes (see README.md)
  preset  TEXT,              -- faces, dpad_vertical or dpad_horizontal when the mapping is a preset; empty otherwise
  answer  TEXT    NOT NULL CHECK (answer IN ('works', 'partial', 'fails')),
  app     TEXT    NOT NULL,  -- the version of GamePort
  updated TEXT    NOT NULL,  -- when the relay saved it, UTC, rounded down to the hour (YYYY-MM-DDTHH:00:00Z)
  UNIQUE (app_id, voter, device)
);
CREATE TABLE IF NOT EXISTS controller_feedback_test (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  mapping TEXT    NOT NULL,
  preset  TEXT,
  answer  TEXT    NOT NULL CHECK (answer IN ('works', 'partial', 'fails')),
  app     TEXT    NOT NULL,
  updated TEXT    NOT NULL,
  UNIQUE (app_id, voter, device)
);
CREATE TABLE IF NOT EXISTS controller_feedback_history (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  mapping TEXT    NOT NULL,
  preset  TEXT,
  answer  TEXT    NOT NULL CHECK (answer IN ('works', 'partial', 'fails')),
  app     TEXT    NOT NULL,
  created TEXT    NOT NULL
);
CREATE TABLE IF NOT EXISTS controller_feedback_history_test (
  id      INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id  INTEGER NOT NULL,
  voter   TEXT    NOT NULL,
  device  TEXT    NOT NULL,
  mapping TEXT    NOT NULL,
  preset  TEXT,
  answer  TEXT    NOT NULL CHECK (answer IN ('works', 'partial', 'fails')),
  app     TEXT    NOT NULL,
  created TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS controller_feedback_game ON controller_feedback (app_id, device);
CREATE INDEX IF NOT EXISTS controller_feedback_test_game ON controller_feedback_test (app_id, device);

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
  run_seconds INTEGER,
  sharpening TEXT,
  sharpen_area INTEGER,
  space_warp INTEGER,
  driver TEXT,          -- the Vulkan driver of the run: one of the app's, or "device"
  driver_version TEXT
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
  run_seconds INTEGER,
  sharpening TEXT,
  sharpen_area INTEGER,
  space_warp INTEGER,
  driver TEXT,          -- the Vulkan driver of the run: one of the app's, or "device"
  driver_version TEXT
);
CREATE INDEX IF NOT EXISTS run_figures_test_game ON run_figures_test (app_id, id);

-- What an answer says of a game besides its verdict (migration 0032): whether the game carries Valve's Unreal plugin for the Steam Frame and whether its extensions were offered.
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

-- The arguments a game was started with when a player answered (migration 0033), one line per answer that says them, and one of source "unknown" for a later answer that says none: read by the console only.
CREATE TABLE IF NOT EXISTS vote_launch (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  voted_at TEXT    NOT NULL,
  verdict  TEXT    NOT NULL,
  app      TEXT    NOT NULL,
  device   TEXT    NOT NULL,
  model    TEXT,
  args     TEXT    NOT NULL,
  source   TEXT    NOT NULL CHECK (source IN ('player', 'list', 'steam', 'none', 'unknown'))
);
CREATE INDEX IF NOT EXISTS vote_launch_game ON vote_launch (app_id, id);
CREATE INDEX IF NOT EXISTS vote_launch_player ON vote_launch (voter);
CREATE TABLE IF NOT EXISTS vote_launch_test (
  id       INTEGER PRIMARY KEY AUTOINCREMENT,
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  voted_at TEXT    NOT NULL,
  verdict  TEXT    NOT NULL,
  app      TEXT    NOT NULL,
  device   TEXT    NOT NULL,
  model    TEXT,
  args     TEXT    NOT NULL,
  source   TEXT    NOT NULL CHECK (source IN ('player', 'list', 'steam', 'none', 'unknown'))
);
CREATE INDEX IF NOT EXISTS vote_launch_test_game ON vote_launch_test (app_id, id);
CREATE INDEX IF NOT EXISTS vote_launch_test_player ON vote_launch_test (voter);

-- The workarounds the developer describes in the console, and the games each is switched on for, by family of device.
CREATE TABLE IF NOT EXISTS workarounds (
  id      TEXT NOT NULL PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  text_en TEXT NOT NULL,
  text_fr TEXT NOT NULL,
  updated TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_workarounds (
  app_id  INTEGER NOT NULL,
  id      TEXT    NOT NULL,
  family  TEXT    NOT NULL,  -- meta (Quest) or pico
  updated TEXT    NOT NULL,
  PRIMARY KEY (app_id, id, family)
);

CREATE TABLE IF NOT EXISTS workarounds_test (
  id      TEXT NOT NULL PRIMARY KEY,
  name_en TEXT NOT NULL,
  name_fr TEXT NOT NULL,
  text_en TEXT NOT NULL,
  text_fr TEXT NOT NULL,
  updated TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS game_workarounds_test (
  app_id  INTEGER NOT NULL,
  id      TEXT    NOT NULL,
  family  TEXT    NOT NULL,  -- meta (Quest) or pico
  updated TEXT    NOT NULL,
  PRIMARY KEY (app_id, id, family)
);

-- What the device and the game were like when a player answered (migration 0037): one line for each player and game, read by the console only.
CREATE TABLE IF NOT EXISTS vote_context (
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  os       TEXT,     -- the version of Android
  sdk      INTEGER,  -- its API level
  os_build TEXT,     -- the system of the maker (PICO OS 5.13.8, a Horizon OS build)
  patch    INTEGER,  -- the patch number the game carried
  up_to_date INTEGER, -- 1 when that is the patch of the GamePort that answered, 0 when it is older
  free_mb  INTEGER,  -- the free space of the device, rounded down
  ram_mb   INTEGER,  -- the memory of the device, rounded
  hz       INTEGER,  -- the refresh rate the player chose for the game, 0 for none
  cpu      INTEGER,  -- the CPU level the player chose, -1 for none
  gpu      INTEGER,  -- the GPU level the player chose, -1 for none
  run_s    INTEGER,  -- how long the last run lasted, in seconds
  options  TEXT,     -- the compatibility options in effect ("recenter:on,passthrough:auto"), empty for none, NULL when not said
  driver   TEXT,     -- the Vulkan driver of the run: one of the app's, or "device"
  driver_version TEXT,
  driver_asked TEXT, -- the driver the player chose, NULL for the device's own
  driver_reverted INTEGER, -- 1 when the game did not start with the chosen one and was started with the device's
  updated  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter)
);
CREATE TABLE IF NOT EXISTS vote_context_test (
  app_id   INTEGER NOT NULL,
  voter    TEXT    NOT NULL,
  os       TEXT,
  sdk      INTEGER,
  os_build TEXT,
  patch    INTEGER,
  up_to_date INTEGER,
  free_mb  INTEGER,
  ram_mb   INTEGER,
  hz       INTEGER,
  cpu      INTEGER,
  gpu      INTEGER,
  run_s    INTEGER,
  options  TEXT,
  driver   TEXT,
  driver_version TEXT,
  driver_asked TEXT,
  driver_reverted INTEGER,
  updated  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter)
);

-- The developer's Steam sign-in, for the console's "Sync from Steam" button (migration 0040): one row, the long-lived token Steam gives after a QR sign-in, read by the console only.
CREATE TABLE IF NOT EXISTS steam_link (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  refresh_token TEXT NOT NULL,
  updated       TEXT NOT NULL
);

-- A short message from the developer to one player about one game (migration 0042): read and declined by the app, closed as answered by the player's next vote or report, written by the console only.
CREATE TABLE IF NOT EXISTS player_requests (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  voter       TEXT    NOT NULL,
  app_id      INTEGER NOT NULL,
  text        TEXT    NOT NULL,
  created     TEXT    NOT NULL,
  expires     TEXT    NOT NULL,
  state       TEXT    NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'answered', 'declined', 'expired')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS player_requests_state ON player_requests (state, expires);
CREATE INDEX IF NOT EXISTS player_requests_voter ON player_requests (voter, app_id);
CREATE TABLE IF NOT EXISTS player_requests_test (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  voter       TEXT    NOT NULL,
  app_id      INTEGER NOT NULL,
  text        TEXT    NOT NULL,
  created     TEXT    NOT NULL,
  expires     TEXT    NOT NULL,
  state       TEXT    NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'answered', 'declined', 'expired')),
  answered_at TEXT
);
CREATE INDEX IF NOT EXISTS player_requests_test_state ON player_requests_test (state, expires);
CREATE INDEX IF NOT EXISTS player_requests_test_voter ON player_requests_test (voter, app_id);

-- The summary of every game, kept as one row per set of answers and emptied after every write (migration 0044).
CREATE TABLE IF NOT EXISTS summary_cache (name TEXT PRIMARY KEY, body TEXT NOT NULL, headers TEXT NOT NULL, built INTEGER NOT NULL);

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
-- The runs where Valve's own Steam client did not connect, and the alerts sent about them (see migration 0048).
CREATE TABLE IF NOT EXISTS official_client_failures (
  day       TEXT    NOT NULL,
  build     TEXT    NOT NULL,
  uncertain INTEGER NOT NULL,
  once      TEXT    NOT NULL,
  app_id    INTEGER NOT NULL,
  reason    TEXT    NOT NULL,
  result    INTEGER NOT NULL,
  app       TEXT    NOT NULL,
  device    TEXT    NOT NULL,
  model     TEXT,
  codename  TEXT,
  PRIMARY KEY (day, build, uncertain, once, app_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS official_client_failures_test (
  day       TEXT    NOT NULL,
  build     TEXT    NOT NULL,
  uncertain INTEGER NOT NULL,
  once      TEXT    NOT NULL,
  app_id    INTEGER NOT NULL,
  reason    TEXT    NOT NULL,
  result    INTEGER NOT NULL,
  app       TEXT    NOT NULL,
  device    TEXT    NOT NULL,
  model     TEXT,
  codename  TEXT,
  PRIMARY KEY (day, build, uncertain, once, app_id)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS official_client_alerts (
  env   TEXT NOT NULL,
  day   TEXT NOT NULL,
  build TEXT NOT NULL,
  PRIMARY KEY (env, day, build)
) WITHOUT ROWID;
-- The engine a game is made with and its version. Two places, both read by the console only:
-- `game_engines` holds what the reports show, one line for a game, a build of the game and a version of the engine: a game changes engine version with an update, so nothing is overwritten.
-- `build` is the version name of the game, empty when it is not known; `version` is empty when only the engine is known; `first_seen` and `last_seen` are days (UTC). Nothing about a player.
-- `vote_history.engine` holds what an answer says ("unreal 5.8.4"), on the line of the answer: different players are counted from there, and nothing more is kept about them.
CREATE TABLE IF NOT EXISTS game_engines (
  app_id     INTEGER NOT NULL,
  build      TEXT    NOT NULL,
  engine     TEXT    NOT NULL,
  version    TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, build, engine, version)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS game_engines_test (
  app_id     INTEGER NOT NULL,
  build      TEXT    NOT NULL,
  engine     TEXT    NOT NULL,
  version    TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, build, engine, version)
) WITHOUT ROWID;

-- Which of Steam's own online functions the reports show (see migration 0051), one line for a player, a game, a build of the game and a function: only what was seen, read by the console only.
-- `voter` is the same short salted hash as in the answers, so a player who answered and sent a report counts once; it is emptied when the report of the player for the game is gone, so the hash never stays longer than the report; `build` is empty when it is not known; the days are UTC.
CREATE TABLE IF NOT EXISTS steam_online_reports (
  app_id     INTEGER NOT NULL,
  voter      TEXT    NOT NULL,
  build      TEXT    NOT NULL,
  code       TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter, build, code)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS steam_online_reports_test (
  app_id     INTEGER NOT NULL,
  voter      TEXT    NOT NULL,
  build      TEXT    NOT NULL,
  code       TEXT    NOT NULL,
  first_seen TEXT    NOT NULL,
  last_seen  TEXT    NOT NULL,
  PRIMARY KEY (app_id, voter, build, code)
) WITHOUT ROWID;

-- The answers about the community ports ("it works" / "it does not work"): one line per port and player, the last answer replaces the one before. They are a set of their own: a port
-- has no Steam app id, and nothing that reads the games reads these tables. The second one is for the test builds (the /test routes).
CREATE TABLE IF NOT EXISTS port_votes (
  port_id  TEXT NOT NULL,  -- the id of the port in the catalog (a lowercase slug), never a Steam app id
  voter    TEXT NOT NULL,  -- a short salted hash, never the id the app keeps
  verdict  TEXT NOT NULL CHECK (verdict IN ('works', 'fails')),
  version  TEXT,           -- the version of the port the answer is about, as the installed app says it
  app      TEXT NOT NULL,  -- the version of GamePort
  device   TEXT NOT NULL,  -- quest, pico, samsung, phone, tablet or other
  model    TEXT,           -- what the device calls itself (Build.MODEL)
  codename TEXT,           -- the codename of the device (Build.DEVICE)
  updated  TEXT NOT NULL,  -- the day, YYYY-MM-DD
  PRIMARY KEY (port_id, voter)
);
CREATE TABLE IF NOT EXISTS port_votes_test (
  port_id  TEXT NOT NULL,  -- the id of the port in the catalog (a lowercase slug), never a Steam app id
  voter    TEXT NOT NULL,  -- a short salted hash, never the id the app keeps
  verdict  TEXT NOT NULL CHECK (verdict IN ('works', 'fails')),
  version  TEXT,           -- the version of the port the answer is about, as the installed app says it
  app      TEXT NOT NULL,  -- the version of GamePort
  device   TEXT NOT NULL,  -- quest, pico, samsung, phone, tablet or other
  model    TEXT,           -- what the device calls itself (Build.MODEL)
  codename TEXT,           -- the codename of the device (Build.DEVICE)
  updated  TEXT NOT NULL,  -- the day, YYYY-MM-DD
  PRIMARY KEY (port_id, voter)
);

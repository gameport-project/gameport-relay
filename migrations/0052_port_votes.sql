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

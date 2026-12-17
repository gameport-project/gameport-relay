-- The developer's Steam sign-in, kept once so the console's "Sync from Steam" button can read the games of the account: one row, the long-lived token Steam gives after a QR sign-in
-- (never the password). Only the console's routes read it. Removing the row signs out.
-- Run once: npx wrangler d1 execute gameport-votes --remote --file=migrations/0040_steam_link.sql
CREATE TABLE IF NOT EXISTS steam_link (
  id            INTEGER PRIMARY KEY CHECK (id = 1),
  refresh_token TEXT NOT NULL,
  updated       TEXT NOT NULL
);

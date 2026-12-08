-- Workarounds described and switched on from the console, with the first two.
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

INSERT OR IGNORE INTO workarounds (id, name_en, name_fr, text_en, text_fr, updated) VALUES ('presence', 'Hands and buttons after the system menu', 'Mains et boutons après le menu système', 'For a game that no longer answers after a visit to the system menu. On each return, the game is told this device was taken off and put back on. Applies at the next start.', 'Pour un jeu qui ne répond plus après un passage par le menu du système. À chaque retour, le jeu est informé que cet appareil a été retiré puis remis. Pris en compte au prochain démarrage.', '2026-12-08');
INSERT OR IGNORE INTO workarounds (id, name_en, name_fr, text_en, text_fr, updated) VALUES ('steam_frame_gpu', 'Online sign-in made for the Steam Frame', 'Connexion en ligne prévue pour le Steam Frame', 'For a game that only signs in through Steam on a Steam Frame. The game is told this device has the Steam Frame''s graphics chip. Applies at the next start.', 'Pour un jeu qui ne se connecte par Steam que sur un Steam Frame. Le jeu est informé que cet appareil a la puce graphique du Steam Frame. Pris en compte au prochain démarrage.', '2026-12-08');
INSERT OR IGNORE INTO workarounds_test (id, name_en, name_fr, text_en, text_fr, updated) VALUES ('presence', 'Hands and buttons after the system menu', 'Mains et boutons après le menu système', 'For a game that no longer answers after a visit to the system menu. On each return, the game is told this device was taken off and put back on. Applies at the next start.', 'Pour un jeu qui ne répond plus après un passage par le menu du système. À chaque retour, le jeu est informé que cet appareil a été retiré puis remis. Pris en compte au prochain démarrage.', '2026-12-08');
INSERT OR IGNORE INTO workarounds_test (id, name_en, name_fr, text_en, text_fr, updated) VALUES ('steam_frame_gpu', 'Online sign-in made for the Steam Frame', 'Connexion en ligne prévue pour le Steam Frame', 'For a game that only signs in through Steam on a Steam Frame. The game is told this device has the Steam Frame''s graphics chip. Applies at the next start.', 'Pour un jeu qui ne se connecte par Steam que sur un Steam Frame. Le jeu est informé que cet appareil a la puce graphique du Steam Frame. Pris en compte au prochain démarrage.', '2026-12-08');

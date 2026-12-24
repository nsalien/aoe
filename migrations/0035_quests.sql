-- Clanuitdagingen: zes rondes met elk één buff (docs/idee-uitdagingen.md, functions/lib/quest.js, QUEST en BUFFS in rules.js).
-- world.quests: 0 = uit (de beheerder zet ze aan in /admin.html), 1 = bezig, 2 = alle zes de rondes zijn gespeeld.
ALTER TABLE world ADD COLUMN quests INTEGER NOT NULL DEFAULT 0;

-- Eén rij per ronde (n = 1 tot 6), gemaakt als de beheerder de uitdagingen aanzet.
CREATE TABLE IF NOT EXISTS quests (
  id INTEGER PRIMARY KEY,
  n INTEGER NOT NULL UNIQUE,
  kind TEXT NOT NULL,                -- site (bouwwerk) | field (slag om de vallei) | convoy (karavaan)
  buff TEXT NOT NULL,                -- de buff van deze ronde (BUFFS)
  status TEXT NOT NULL,              -- planned | open (aangekondigd) | active | done
  announce_at INTEGER NOT NULL,
  start_at INTEGER NOT NULL,
  end_at INTEGER,                    -- uiterlijk einde (vanaf het begin bekend)
  x INTEGER, y INTEGER,              -- plek op de wereldkaart (vanaf de aankondiging)
  data TEXT NOT NULL DEFAULT '{}',   -- JSON: stand van de uitdaging
  winner_team INTEGER,               -- NULL en done = niemand won, de buff is weg
  winner_name TEXT,
  ended_at INTEGER,
  give INTEGER NOT NULL DEFAULT 0,   -- 1 = de steden van de winnaars krijgen hun buff nog
  version INTEGER NOT NULL DEFAULT 0
);

-- Troepen die op het veld wachten op de Slag om de Vallei (per speler één rij, zoals hill_troops).
CREATE TABLE IF NOT EXISTS quest_troops (
  id INTEGER PRIMARY KEY,
  quest_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  from_town INTEGER NOT NULL,
  units TEXT NOT NULL,
  v INTEGER NOT NULL DEFAULT 0,
  UNIQUE (quest_id, player_id)
);
CREATE INDEX IF NOT EXISTS quest_troops_player ON quest_troops (player_id);

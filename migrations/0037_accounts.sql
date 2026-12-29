-- Accounts die blijven bestaan over de seizoenen heen (gevraagd 29/12): één login per speler, met zijn verdiende titels.
-- players = wie in deze wereld meespeelt (naam in het spel, clan, punten); een nieuw seizoen wist die, een account nooit.
-- Zie functions/lib/titles.js, functions/lib/season.js en public/shared/titles.js.
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY,
  login TEXT NOT NULL UNIQUE COLLATE NOCASE, -- loginnaam (verandert niet)
  pass_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  name TEXT,                                 -- de laatste naam in het spel (voorstel bij het volgende seizoen)
  created_at INTEGER NOT NULL,
  title TEXT,                                -- de gekozen titel (sleutel uit TITLES) of leeg
  titles TEXT NOT NULL DEFAULT '{}',         -- JSON: { sleutel: { at, n, s: [seizoenen] } }
  title_seen INTEGER NOT NULL DEFAULT 0,     -- titels tot dit tijdstip bekeek de speler al
  career TEXT NOT NULL DEFAULT '{}'          -- JSON: tellers van alle afgesloten seizoenen samen (zoals players.stats), seasons = aantal
);

ALTER TABLE players ADD COLUMN account_id INTEGER;

-- iedereen die nu meespeelt, houdt zijn login en wachtwoord; zijn naam in het spel blijft dezelfde
INSERT INTO accounts (login, pass_hash, salt, name, created_at)
SELECT name, pass_hash, salt, name, created_at FROM players WHERE bot = 0;
UPDATE players SET account_id = (SELECT id FROM accounts WHERE login = players.name) WHERE bot = 0;
CREATE UNIQUE INDEX IF NOT EXISTS players_account ON players(account_id) WHERE account_id IS NOT NULL;

-- de erelijst: de eindstand van elk afgesloten seizoen (world_key = world.created_at: hooguit één keer per wereld)
CREATE TABLE IF NOT EXISTS seasons (
  id INTEGER PRIMARY KEY,
  world_key TEXT NOT NULL UNIQUE,
  start_at INTEGER NOT NULL,
  end_at INTEGER NOT NULL,
  winner TEXT,
  data TEXT NOT NULL                         -- JSON: { players, teams, titles: { sleutel: [namen] } }
);

-- wanneer de titels van dit seizoen uitgedeeld werden (leeg = nog niet)
ALTER TABLE world ADD COLUMN settled_at INTEGER;

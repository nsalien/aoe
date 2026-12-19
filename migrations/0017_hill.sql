-- Koning van de Heuvel (zie functions/lib/hill.js en HILL in public/shared/rules.js).

-- Eén rij per heuvelstad (ronde). Een actieve heuvel: status = 'active'. De Wachters (bot = 1) houden de stad tot iemand
-- hun laatste leger verslaat; daarna houdt een speler (holder_player) ze voor zijn clan (holder_team).
CREATE TABLE IF NOT EXISTS hills (
  id INTEGER PRIMARY KEY,
  round INTEGER NOT NULL,            -- 1, 2, 3, …
  name TEXT NOT NULL,
  x INTEGER NOT NULL,
  y INTEGER NOT NULL,
  civ TEXT NOT NULL,                 -- bouwstijl
  status TEXT NOT NULL,              -- active | done
  bot INTEGER NOT NULL DEFAULT 1,    -- de Wachters zitten er nog
  bot_units TEXT NOT NULL,           -- JSON: hun garnizoen op het tijdstip bot_at (daarna groeit het traag terug)
  bot_at INTEGER NOT NULL,
  holder_player INTEGER,             -- de koning (NULL: de Wachters of een lege stad)
  holder_team INTEGER,               -- zijn clan
  held_since INTEGER,                -- sinds wanneer die clan de stad houdt
  times TEXT NOT NULL DEFAULT '{}',  -- JSON { clan-id: ms } afgesloten tijd per clan in deze ronde
  last_at INTEGER NOT NULL DEFAULT 0,-- laatste aanval die aankwam (wachtrij van 15 minuten)
  created_at INTEGER NOT NULL,
  ended_at INTEGER,
  winner_team INTEGER,
  winner_name TEXT,
  version INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS hills_status ON hills (status);

-- Troepen van spelers in de heuvelstad (de koning en zijn clanleden), per speler één rij.
CREATE TABLE IF NOT EXISTS hill_troops (
  id INTEGER PRIMARY KEY,
  hill_id INTEGER NOT NULL,
  player_id INTEGER NOT NULL,
  from_town INTEGER NOT NULL,
  units TEXT NOT NULL,
  v INTEGER NOT NULL DEFAULT 0,
  UNIQUE (hill_id, player_id)
);
CREATE INDEX IF NOT EXISTS hill_troops_player ON hill_troops (player_id);

-- Relikwieën. status: stored (in een monument, town_id), prep (verplaatsing aangekondigd, vertrekt op 'until'),
-- moving (onderweg naar to_town), carried (meegenomen door een leger dat terugkeert, march_id),
-- choose (de koning kiest nog welk clanlid ze krijgt, tot 'until').
CREATE TABLE IF NOT EXISTS relics (
  id INTEGER PRIMARY KEY,
  round INTEGER NOT NULL,
  status TEXT NOT NULL,
  player_id INTEGER,                 -- eigenaar
  town_id INTEGER,                   -- waar ze ligt (stored, prep)
  to_player INTEGER,
  to_town INTEGER,
  from_x INTEGER, from_y INTEGER, to_x INTEGER, to_y INTEGER,
  depart_at INTEGER, arrive_at INTEGER,
  march_id INTEGER,
  until INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS relics_town ON relics (town_id);
CREATE INDEX IF NOT EXISTS relics_player ON relics (player_id);
CREATE INDEX IF NOT EXISTS relics_march ON relics (march_id);

-- Wat er gebeurde (voor de geschiedenis in het spel en de meldingen 'relikwie' op de gsm).
CREATE TABLE IF NOT EXISTS hill_log (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,                -- spawn | capture | empty | round | relic | move | arrive | steal | lost | win
  text TEXT NOT NULL,
  push INTEGER NOT NULL DEFAULT 0    -- 1 = ook als melding op de gsm
);

-- wanneer de volgende heuvelstad verschijnt (0 = nog te bepalen) en wie het spel won
ALTER TABLE world ADD COLUMN hill_next INTEGER NOT NULL DEFAULT 0;
ALTER TABLE world ADD COLUMN ended_at INTEGER;
ALTER TABLE world ADD COLUMN winner_team INTEGER;
ALTER TABLE world ADD COLUMN winner_name TEXT;

-- aanvallen op de heuvelstad vinden (wachtrij)
CREATE INDEX IF NOT EXISTS marches_target ON marches (target_kind, target_id);

-- meldingen 'relikwie' per toestel (standaard aan): relic_at = eerste gebeurtenis die nog gemeld moet worden
ALTER TABLE push_subs ADD COLUMN n_relic INTEGER NOT NULL DEFAULT 1;
ALTER TABLE push_subs ADD COLUMN relic_at INTEGER;
CREATE INDEX IF NOT EXISTS push_subs_relic ON push_subs (relic_at) WHERE relic_at IS NOT NULL;

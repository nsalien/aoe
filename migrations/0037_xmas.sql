-- Het kerstverhaal: de ontvoering van de Kerstman (docs/kerstverhaal.md, functions/lib/xmas.js, XMAS in rules.js).
-- world.xmas: 0 = uit (de beheerder zet het aan in /admin.html), 1 = bezig, 2 = afgelopen (elke clan is klaar). xmas_end = uiterlijk einde.
ALTER TABLE world ADD COLUMN xmas INTEGER NOT NULL DEFAULT 0;
ALTER TABLE world ADD COLUMN xmas_end INTEGER;

-- Eén rij per clan: elke clan speelt haar eigen verhaal.
CREATE TABLE IF NOT EXISTS xmas (
  id INTEGER PRIMARY KEY,
  team_id INTEGER NOT NULL UNIQUE,
  status TEXT NOT NULL,              -- trail (cadeaus) | deer (rendieren) | camp (schuilplaats) | cage (enkel nog de sloten) | done | lost
  at INTEGER NOT NULL,               -- begin van dit hoofdstuk
  until INTEGER,                     -- dan gaat het vanzelf verder
  x INTEGER, y INTEGER,              -- de schuilplaats op de wereldkaart (vanaf camp)
  data TEXT NOT NULL DEFAULT '{}',   -- JSON: by (wat elke speler deed), units/start (wachters), locks, gifts, given
  version INTEGER NOT NULL DEFAULT 0
);

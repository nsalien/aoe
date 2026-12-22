-- Seizoen 4 (seasonRules, v >= 4): vaste relikwiepunten en een heuvelstad met of zonder wachttorens.

-- Een relikwie die HILL.season4.relicScoreMs onafgebroken in een stad van dezelfde clan lag, verdwijnt (rij in relics weg) en
-- wordt hier een vast punt van die clan. Elke ronde geeft één relikwie, dus hooguit één punt per ronde.
CREATE TABLE IF NOT EXISTS relic_points (
  round INTEGER PRIMARY KEY,         -- de ronde (heuvelstad) waar de relikwie vandaan kwam
  team_id INTEGER NOT NULL,          -- de clan die het punt kreeg
  player_id INTEGER,                 -- in wiens stad ze lag
  town TEXT,                         -- naam van die stad
  at INTEGER NOT NULL                -- wanneer
);
CREATE INDEX IF NOT EXISTS relic_points_team ON relic_points (team_id);

-- heeft deze heuvelstad wachttorens (0 = seizoen zonder wachttorens)
ALTER TABLE hills ADD COLUMN towers INTEGER NOT NULL DEFAULT 1;

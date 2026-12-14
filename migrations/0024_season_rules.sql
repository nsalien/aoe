-- Regels per seizoen (zie seasonRules in public/shared/rules.js): JSON { v, hiddenRelics }.
-- De lopende wereld krijgt '{}' = de oude regels (2 heuvelsteden per week, relikwie 2 uur aangekondigd en 48 uur blijven,
-- iedereen ziet waar de relikwieën liggen). Een nieuwe wereld via /admin.html krijgt v = 2 en de keuze 'Relikwieën verborgen'.
ALTER TABLE world ADD COLUMN opts TEXT NOT NULL DEFAULT '{}';

-- Verborgen relikwieën: wat een clan weet. Een rij = de clan zag bij een aanval of verkenning een relikwie in die stad
-- (seen_at, door player_id). Ze blijft staan, ook als de relikwie intussen verplaatst werd, tot de clan die stad opnieuw
-- aanvalt of verkent en er niets meer ligt (dan verdwijnt de rij).
CREATE TABLE IF NOT EXISTS relic_intel (
  team_id INTEGER NOT NULL,
  town_id INTEGER NOT NULL,
  seen_at INTEGER NOT NULL,
  player_id INTEGER,
  PRIMARY KEY (team_id, town_id)
);

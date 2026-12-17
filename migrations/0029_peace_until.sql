-- Extra vrede voor één speler: players.peace_until = tijdstip (ms) tot wanneer hij zeker vrede heeft,
-- bovenop de gewone vrede (world.prep_ms na zijn start). 0 = enkel de gewone vrede. Zie peaceEnd() in functions/lib/game.js.
ALTER TABLE players ADD COLUMN peace_until INTEGER NOT NULL DEFAULT 0;

-- Matthy777 krijgt 7 dagen extra vrede, bovenop het einde van zijn gewone vrede (gevraagd op 17/12/2026).
UPDATE players
SET peace_until = MAX(created_at, (SELECT start_at FROM world WHERE id = 1)) + (SELECT prep_ms FROM world WHERE id = 1) + 7 * 86400000
WHERE name = 'Matthy777' AND EXISTS (SELECT 1 FROM world WHERE id = 1);

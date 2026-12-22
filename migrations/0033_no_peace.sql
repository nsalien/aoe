-- Geen vrede meer in de lopende wereld (gevraagd op 22/12/2026: "Haal de vrede bij alle spelers in de huidige wereld weg").
-- Vrede is per speler: world.prep_ms na zijn start, of players.peace_until (extra vrede); zie peaceEnd() in functions/lib/game.js.
-- Beide op 0 = iedereen kan meteen aanvallen en aangevallen worden, ook wie later nog inschrijft.
-- Enkel voor deze wereld (herkend aan haar begin): een nieuwe wereld via /admin.html krijgt weer de vrede die daar gekozen wordt.
UPDATE players SET peace_until = 0
WHERE peace_until <> 0 AND EXISTS (SELECT 1 FROM world WHERE id = 1 AND created_at = 1797936136653);

UPDATE world SET prep_ms = 0 WHERE id = 1 AND created_at = 1797936136653;

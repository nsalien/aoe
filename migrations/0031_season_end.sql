-- Het lopende seizoen afsluiten, zonder winnaar (gevraagd op 21/12/2026: "Sluit het seizoen af, geen winnaars").
-- Zelfde als /admin/end (endSeason in functions/lib/hill.js): world.ended_at = nu, winner_team en winner_name leeg, en de heraut
-- meldt het in de wereldchat en het logboek van de heuvel. Niets gebeurt als het seizoen al afgelopen is of er geen wereld is.
INSERT INTO messages (channel, player_id, name, text, created_at)
SELECT 'world', 0, 'Heraut', 'Het seizoen is afgesloten, zonder winnaar. Bedankt om mee te spelen!', CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM world WHERE id = 1 AND ended_at IS NULL;

INSERT INTO hill_log (at, kind, text, push)
SELECT CAST(strftime('%s', 'now') AS INTEGER) * 1000, 'end', 'Het seizoen is afgesloten, zonder winnaar. Bedankt om mee te spelen!', 1
FROM world WHERE id = 1 AND ended_at IS NULL;

UPDATE world SET ended_at = CAST(strftime('%s', 'now') AS INTEGER) * 1000, winner_team = NULL, winner_name = NULL
WHERE id = 1 AND ended_at IS NULL;

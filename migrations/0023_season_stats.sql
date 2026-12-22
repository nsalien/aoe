-- Statistieken van het seizoen: getoond in het eindscherm als een clan wint (seizoensoverzicht). Per speler één JSON met
-- tellers (zie functions/lib/stats.js): speeltijd, aanvallen gedaan/gewonnen, aanvallen binnengekregen/afgeslagen,
-- troepen verloren/verslagen, buit gestolen/verloren, roverskampen, vazallen, verraad, relikwieën gestolen.
ALTER TABLE players ADD COLUMN stats TEXT NOT NULL DEFAULT '{}';
-- vanaf wanneer gevechten en speeltijd geteld zijn (NULL = vanaf de start van de wereld)
ALTER TABLE world ADD COLUMN stats_from INTEGER;
ALTER TABLE world ADD COLUMN play_from INTEGER;

-- Het lopende seizoen: de gevechten van de laatste 14 dagen komen uit de rapporten (oudere rapporten worden opgeruimd,
-- dus die tellen voor niemand). Elk gevecht één keer, uit het rapport van de aanvaller; de verdediger via zijn naam.
-- Bij een stad met versterking of een heuvelstad met meerdere verdedigers krijgt de verdediger (of koning) alles.
CREATE TABLE stats_fight AS
SELECT r.player_id AS att,
  (SELECT p.id FROM players p WHERE p.name = json_extract(r.data, '$.defender.name')) AS def,
  CASE WHEN json_extract(r.data, '$.type') = 'field' THEN 'field'
       WHEN json_extract(r.data, '$.camp') THEN 'camp'
       WHEN json_extract(r.data, '$.hill') THEN 'hill' ELSE 'town' END AS kind,
  CASE WHEN json_extract(r.data, '$.attWins') THEN 1 ELSE 0 END AS won,
  (SELECT IFNULL(SUM(value), 0) FROM json_each(r.data, '$.attLost') WHERE type IN ('integer', 'real')) AS alost,
  (SELECT IFNULL(SUM(value), 0) FROM json_each(r.data, '$.defLost') WHERE type IN ('integer', 'real')) AS dlost,
  (SELECT IFNULL(SUM(value), 0) FROM json_each(r.data, '$.loot') WHERE type IN ('integer', 'real')) AS loot,
  CASE WHEN json_extract(r.data, '$.noble.conquered') THEN 1 ELSE 0 END AS vas,
  CASE WHEN json_extract(r.data, '$.betray') THEN 1 ELSE 0 END AS betray,
  IFNULL(json_extract(r.data, '$.relics.stolen'), 0) AS relics
FROM reports r
WHERE r.kind = 'attack' AND r.created_at >= (CAST(strftime('%s', 'now') AS INTEGER) - 14 * 86400) * 1000
  AND json_extract(r.data, '$.type') IN ('battle', 'field');

CREATE TABLE stats_add (pid INTEGER, k TEXT, v INTEGER);
-- de aanvaller (een aanval = op een stad of de heuvelstad; roverskampen en open veld apart)
INSERT INTO stats_add SELECT att, 'att', 1 FROM stats_fight WHERE kind IN ('town', 'hill');
INSERT INTO stats_add SELECT att, 'attWon', won FROM stats_fight WHERE kind IN ('town', 'hill');
INSERT INTO stats_add SELECT att, 'lost', alost FROM stats_fight;
INSERT INTO stats_add SELECT att, 'killed', dlost FROM stats_fight;
INSERT INTO stats_add SELECT att, 'loot', loot FROM stats_fight WHERE kind = 'town';
INSERT INTO stats_add SELECT att, 'camps', won FROM stats_fight WHERE kind = 'camp';
INSERT INTO stats_add SELECT att, 'vassals', vas FROM stats_fight WHERE kind = 'town';
INSERT INTO stats_add SELECT att, 'betray', betray FROM stats_fight WHERE kind = 'town';
INSERT INTO stats_add SELECT att, 'relics', relics FROM stats_fight WHERE kind = 'town';
-- de verdediger
INSERT INTO stats_add SELECT def, 'hit', 1 FROM stats_fight WHERE kind = 'town' AND def IS NOT NULL;
INSERT INTO stats_add SELECT def, 'held', 1 - won FROM stats_fight WHERE kind = 'town' AND def IS NOT NULL;
INSERT INTO stats_add SELECT def, 'looted', loot FROM stats_fight WHERE kind = 'town' AND def IS NOT NULL;
INSERT INTO stats_add SELECT def, 'lost', dlost FROM stats_fight WHERE kind <> 'camp' AND def IS NOT NULL;
INSERT INTO stats_add SELECT def, 'killed', alost FROM stats_fight WHERE kind <> 'camp' AND def IS NOT NULL;

CREATE TABLE stats_sum AS
SELECT pid, k, CAST(ROUND(SUM(v)) AS INTEGER) AS v FROM stats_add WHERE pid IS NOT NULL GROUP BY pid, k HAVING SUM(v) > 0;
UPDATE players SET stats = (SELECT json_group_object(k, v) FROM stats_sum WHERE pid = players.id)
WHERE id IN (SELECT pid FROM stats_sum);

DROP TABLE stats_sum;
DROP TABLE stats_add;
DROP TABLE stats_fight;

-- gevechten tellen vanaf 14 dagen geleden, de speeltijd vanaf nu (een wereld die later begint: vanaf haar start)
UPDATE world SET
  stats_from = MAX(start_at, (CAST(strftime('%s', 'now') AS INTEGER) - 14 * 86400) * 1000),
  play_from = MAX(start_at, CAST(strftime('%s', 'now') AS INTEGER) * 1000)
WHERE id = 1;

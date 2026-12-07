-- De Wachters: 400 bevolking aan soldaten (HILL.garrison in rules.js), ook in de heuvelstad die er al is (gevraagd 4/12/2026).
-- botUnitsAt houdt elke soort op hooguit dit begin: wie er nu meer heeft, valt meteen terug; wie al sneuvelde, blijft weg
-- en groeit traag terug tot dit begin.
UPDATE hills SET bot_start = '{"spear":95,"sword":80,"archer":120,"knight":30,"rider":20,"priest":5}' WHERE status = 'active';

-- Controle op bots (zie 0026): de laatste verzoeken die niet uit een gewone browser kwamen, als JSON-lijst [[tijd, "GET /state?…"], …]
-- (hooguit 40; een GET hooguit één keer per minuut, acties zoals POST /build altijd). Zo ziet de beheerder wat zo'n script doet.
ALTER TABLE players ADD COLUMN odd_log TEXT;

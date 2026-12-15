-- Speeltijd (players.stats.play) telt voortaan enkel via de peiling van het spel zelf: /state met act=1 (het spel is
-- zichtbaar en je deed in de laatste 5 minuten iets). Vroeger telde elk verzoek mee, ook de chat die in een verborgen
-- tabblad elke minuut bleef peilen: zo liep de speeltijd 's nachts door. play_at = de vorige getelde peiling (los van
-- last_seen, dat elk verzoek bijwerkt).
ALTER TABLE players ADD COLUMN play_at INTEGER NOT NULL DEFAULT 0;
-- Controle op bots (beheer, /admin.html): de laatste keer dat een verzoek niet uit een gewone browser kwam (geen
-- sec-fetch-mode, een gestuurde browser zoals Selenium/Puppeteer, of een script), hoeveel minuten dat gebeurde en met
-- welke user-agent. Gewone spelers schrijven hier nooit iets.
ALTER TABLE players ADD COLUMN odd_at INTEGER;
ALTER TABLE players ADD COLUMN odd_n INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN odd_ua TEXT;

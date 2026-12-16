-- Rapporten delen met je clan. Een kopie van het rapport hangt aan een bericht in de clanchat:
--   messages.report = JSON { rid, kind, title, res, at, note, data } (rid = id van het rapport, res = 'win'/'lose'/null,
--   at = tijdstip van het rapport, note = opmerking van wie deelde, data = de inhoud zoals in reports.data).
-- Zo verdwijnt de kopie samen met het bericht (de chat ruimt oude berichten zelf op) en blijft ze bij de clan, ook als wie
-- deelde later van clan wisselt of het rapport zelf al opgeruimd werd.
ALTER TABLE messages ADD COLUMN report TEXT;
-- reports.shared = de clan (team_id) waarmee dit rapport al gedeeld werd: niet twee keer, na een clanwissel wel opnieuw.
ALTER TABLE reports ADD COLUMN shared INTEGER;

-- Roverskampen groeien vanaf nu met de tijd: troepen en buit volgen uit het moment van ontstaan (state.born, zie campNow in
-- public/shared/rules.js). Een verslagen kamp verdwijnt en elders verschijnt een nieuw kamp. Alle bestaande kampen beginnen
-- vandaag opnieuw als vers kamp (ook de kampen die geplunderd waren).
UPDATE camps SET state = json_object('born', CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)), version = version + 1;

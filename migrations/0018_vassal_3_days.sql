-- Vazallen komen weer vanzelf vrij na 3 dagen (VASSAL.ms in rules.js, echte tijd).
-- Wie sinds 3/12/2026 vazal werd, had geen einddatum (until = 0): die krijgt er nu een, 3 dagen na het begin.
-- De volgende beurt van de vazal (schatting of einde) valt hooguit op die einddatum, zodat hij op tijd vrij is.
UPDATE vassals SET until = since + 259200000, next_tribute = MIN(next_tribute, since + 259200000) WHERE until = 0;
-- en hetzelfde in de stad zelf (towns.state.vas), met een nieuwe versie zodat niemand een oudere stand terugschrijft
UPDATE towns SET state = json_set(state, '$.vas.until', json_extract(state, '$.vas.since') + 259200000), version = version + 1
WHERE json_valid(state) AND json_extract(state, '$.vas.lord') IS NOT NULL AND json_extract(state, '$.vas.until') = 0
  AND json_extract(state, '$.vas.since') IS NOT NULL;

-- Een nieuwe heuvelstad verschijnt 24 uur nadat de relikwie van de vorige ronde bij haar eigenaar aankwam (gevraagd op
-- 18/12/2026, voor alle heuvelsteden). hill_next = -1 (HILL_WAIT in functions/lib/hill.js): de volgende wacht op die relikwie.
-- hillTick rekent het moment uit (afterRelic): aankomst van de laatste relikwie + 24 uur. Enkel als er al een heuvelstad was;
-- een wereld zonder heuvelstad houdt haar eerste moment (of wacht op het eerste monument).
UPDATE world SET hill_next = -1 WHERE ended_at IS NULL AND EXISTS (SELECT 1 FROM hills);

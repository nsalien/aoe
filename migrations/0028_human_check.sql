-- Menscontrole (functions/lib/human.js): een sessie moet om de 30 minuten bevestigen dat er een mens speelt ('Speel je
-- nog?', met Cloudflare Turnstile als dat ingesteld is). human_at = laatste bevestiging (0 = nog nooit: oude sessies en,
-- met Turnstile, een nieuwe aanmelding). Elke bevestiging geeft een nieuwe sessiesleutel; de oude vervalt meteen.
ALTER TABLE sessions ADD COLUMN human_at INTEGER NOT NULL DEFAULT 0;
-- hoe vaak (in minuten) een aangemelde sessie de menscontrole niet beantwoordde: een script dat zich als browser voordoet
-- blijft dat doen, een gewone speler bevestigt (beheer, /admin.html)
ALTER TABLE players ADD COLUMN hc_n INTEGER NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN hc_at INTEGER;
-- schakelaars van het beheer: JSON { strict, human } (NULL = standaard: aan op https, uit lokaal en in de tests)
ALTER TABLE world ADD COLUMN guard TEXT;

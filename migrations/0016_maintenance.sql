-- Onderhoud: zolang world.maintenance = 1 antwoordt de server op elk spelverzoek "even onderhoud" (503) en doet de
-- cron-worker niets. Zo schrijft niemand naar de database terwijl scripts/deploy.sh ze kopieert (verhuis naar een
-- andere regio). Niets gaat verloren: het spel rekent alles uit de tijd, dus na het onderhoud loopt alles gewoon verder.
ALTER TABLE world ADD COLUMN maintenance INTEGER NOT NULL DEFAULT 0;

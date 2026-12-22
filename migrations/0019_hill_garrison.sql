-- Het begingarnizoen van de Wachters per heuvelstad (JSON). De Wachters groeien terug tot dit begin, nooit hoger.
-- Een nieuwe heuvelstad krijgt HILL.garrison uit rules.js (sinds 4/12/2026: 400 troepen). Heuvelsteden die er al waren,
-- houden hun garnizoen van toen (700 troepen = 800 bevolking).
ALTER TABLE hills ADD COLUMN bot_start TEXT;
UPDATE hills SET bot_start = '{"spear":190,"sword":160,"archer":240,"knight":60,"rider":40,"priest":10}' WHERE bot_start IS NULL;

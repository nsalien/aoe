-- Zelf besturen aanmoedigen: ook de verdediger kiest vooraf hoe een aanval op zijn stad verloopt.
--   marches.def_mode = keuze van de verdediger voor een aanval die nog onderweg is: 'manual' (zelf besturen), 'auto' of NULL
-- (marches.pref_mode = de keuze van de aanvaller, bestaat al.)
-- battles.att_mode kent sindsdien ook 'wait': de aanvaller koos zelf besturen maar is er nog niet; zijn leger wacht voor de
-- poort tot battles.choose_until (COMMAND.waitMs in rules.js).
ALTER TABLE marches ADD COLUMN def_mode TEXT;

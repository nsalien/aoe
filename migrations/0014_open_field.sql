-- Open veldslag: de verdediger kan een aanval onderweg tegemoet gaan (een mars met kind 'intercept', target_kind 'march').
-- Een aanval die zo'n slag in open veld uitvocht, mag daarna nog terugkeren in plaats van door te stoten naar de stad.
ALTER TABLE marches ADD COLUMN fought INTEGER NOT NULL DEFAULT 0;

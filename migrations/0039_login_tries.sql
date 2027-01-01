-- Rem op het raden van wachtwoorden (functions/lib/account.js): foute pogingen per account en per adres. k = een onleesbare afdruk (hash) van
-- waarvandaan en voor wie, n = hoe vaak fout, at = de eerste foute poging van dit tijdvak. De cron-worker ruimt ze elk uur op.
CREATE TABLE IF NOT EXISTS login_tries (
  k TEXT PRIMARY KEY,
  n INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL
);

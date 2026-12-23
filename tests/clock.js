// Vaste klok voor alle tests (npm test laadt dit bestand vóór elk testbestand, zie package.json): vrijdag 8 januari 2027, 9 uur
// Belgische tijd. Door de avondklok (CURFEW in rules.js) weigert de server 's avonds en 's nachts aanvallen: met de echte klok zou
// een test die een leger stuurt, na 21.30 u falen (en zo een deploy tegenhouden). Vanaf dit moment is er 60 uur lang geen avondklok.
export const realNow = Date.now; // de echte klok (bv. voor een migratie die met de klok van SQLite rekent)
const shift = Date.UTC(2027, 0, 8, 8, 0) - realNow();
Date.now = () => realNow() + shift;

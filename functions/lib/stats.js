// Statistieken van het seizoen (players.stats, JSON). Ze worden bij elk gevecht opgeteld en pas getoond als een clan
// het spel wint (seizoensoverzicht in het eindscherm, via /leaderboard). Migratie 0023 vulde ze aan uit de rapporten.
//   play    speeltijd in ms (zie handle() in routes.js: enkel terwijl het spel zichtbaar open staat en je iets doet)
//   att     aanvallen gedaan (op een stad van een speler of computerspeler, of op de heuvelstad)
//   attWon  daarvan gewonnen
//   hit     aanvallen binnengekregen (op je eigen stad)
//   held    daarvan afgeslagen
//   lost    eigen troepen gesneuveld (aanvallen, verdedigen, versterking, heuvelstad, open veld, roverskampen)
//   killed  vijandelijke troepen verslagen (in een verdediging gedeeld naar de waarde van elk leger, zoals de punten)
//   loot    buit gestolen uit steden van andere spelers (zonder krijgsbuit of de schat van rovers)
//   looted  buit verloren aan plunderaars
//   camps   roverskampen verslagen
//   vassals steden tot vazal gemaakt
//   betray  aanvallen op een clanlid (verraad)
//   relics  relikwieën gestolen
import { countUnits } from '../../public/shared/battle.js';

export const STAT_KEYS = ['play', 'att', 'attWon', 'hit', 'held', 'lost', 'killed', 'loot', 'looted', 'camps', 'vassals', 'betray', 'relics'];
const OK = new Set(STAT_KEYS);
// speeltijd: hooguit zoveel tussen twee verzoeken telt mee (langer = je was weg)
export const PLAY_GAP = 180000;

// Eén UPDATE per speler: gevechtspunten (kill_pts) en statistieken samen, zodat een gevecht geen extra D1-query's kost.
export async function tally(db, playerId, pts, d = {}) {
  if (!playerId) return;
  const p = Math.max(0, Math.round(pts || 0));
  const keys = Object.keys(d).filter((k) => OK.has(k) && Math.round(d[k] || 0) > 0);
  if (!p && !keys.length) return;
  let sql = 'UPDATE players SET kill_pts = kill_pts + ?';
  if (keys.length) sql += `, stats = json_set(stats, ${keys.map((k) => `'$.${k}', IFNULL(json_extract(stats, '$.${k}'), 0) + ?`).join(', ')})`;
  await db.prepare(`${sql} WHERE id = ?`).bind(p, ...keys.map((k) => Math.round(d[k])), playerId).run();
}

// n verdelen naar gewichten (grootste rest): de delen tellen altijd exact op tot n
export function shares(n, weights) {
  const tot = weights.reduce((a, w) => a + Math.max(0, w), 0);
  if (!weights.length) return [];
  if (tot <= 0) return weights.map((_, i) => (i === 0 ? n : 0));
  const raw = weights.map((w) => (n * Math.max(0, w)) / tot);
  const out = raw.map(Math.floor);
  let rest = n - out.reduce((a, v) => a + v, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let j = 0; rest > 0 && j < order.length; j++, rest--) out[order[j][1]] += 1;
  return out;
}

export const unitsOf = (u) => countUnits(u || {});
export const resSum = (o) => Object.values(o || {}).reduce((a, v) => a + (Number(v) || 0), 0);

export function parseStats(txt) {
  try {
    const o = JSON.parse(txt || '{}');
    const out = {};
    for (const k of STAT_KEYS) out[k] = Math.max(0, Math.round(Number(o[k]) || 0));
    return out;
  } catch {
    return Object.fromEntries(STAT_KEYS.map((k) => [k, 0]));
  }
}

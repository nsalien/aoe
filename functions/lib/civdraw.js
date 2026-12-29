// Het volk loten bij het inschrijven (seasonRules(world).drawCiv, twee vaste clans).
//  - elk volk één keer: enkel volkeren die nog niemand heeft (8 spelers = 8 volkeren; daarna een nieuwe ronde)
//  - nooit het volk dat die speler vorig seizoen had. Welk dat was, staat in config 'civs:prev' = { naam: volk }: /admin/reset bewaart
//    het vóór de spelers gewist worden. Een speler wordt herkend aan zijn loginnaam (accounts.login; hoofdletters, spaties en accenten tellen niet).
import { CIV_IDS } from '../../public/shared/rules.js';

export const PREV_KEY = 'civs:prev';
export const SEASON_MIN_MS = 3 * 24 * 3600000; // korter gespeeld = geen seizoen (verkeerd gestart): dan blijft de vorige lijst staan

export const nameKey = (name) => {
  const n = String(name).normalize('NFKD').toLowerCase();
  return n.replace(/[^\p{L}\p{N}]+/gu, '') || n;
};

// config 'civs:prev' (tekst) → { naamsleutel: volk }
export function prevCivs(text) {
  let o = null;
  try { o = JSON.parse(text || '{}'); } catch { /* leeg */ }
  const out = {};
  for (const [name, civ] of Object.entries(o && typeof o === 'object' ? o : {})) if (CIV_IDS.includes(civ)) out[nameKey(name)] = civ;
  return out;
}

// used = de volkeren die al vergeven zijn, prev = prevCivs(), name = wie nu inschrijft, others = de namen die al meespelen.
// Het lot kiest, maar kijkt vooruit: anders kan voor de laatste speler enkel zijn eigen oude volk overblijven. Voor elk vrij volk tellen
// we wie het vorig seizoen had en nog niet inschreef. Zet je die aantallen van klein naar groot en is het i-de aantal (vanaf 0) hooguit
// i, dan komt iedereen aan een ander volk, in welke volgorde ze ook inschrijven. Lukt dat niet, dan zo dicht mogelijk erbij.
export function drawCiv(used, prev = {}, name = '', others = [], rnd = Math.random) {
  const count = (c) => used.filter((u) => u === c).length;
  const least = Math.min(...CIV_IDS.map(count));
  const free = CIV_IDS.filter((c) => count(c) === least);
  const here = new Set([name, ...others].map(nameKey));
  const waiting = Object.fromEntries(CIV_IDS.map((c) => [c, 0]));
  for (const [k, c] of Object.entries(prev)) if (!here.has(k)) waiting[c]++;
  const old = prev[nameKey(name)];
  const may = free.filter((c) => c !== old);
  const risk = (pick) => free.filter((c) => c !== pick).map((c) => waiting[c]).sort((a, b) => a - b).reduce((sum, n, i) => sum + Math.max(0, n - i), 0);
  const list = (may.length ? may : free).map((c) => ({ c, risk: risk(c) }));
  const low = Math.min(...list.map((x) => x.risk));
  const best = list.filter((x) => x.risk === low);
  return best[Math.floor(rnd() * best.length)].c;
}

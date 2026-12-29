// Statistieken van het seizoen (players.stats, JSON). Ze worden bij elk gevecht opgeteld en pas getoond als een clan
// het spel wint (seizoensoverzicht in het eindscherm, via /leaderboard). Migratie 0023 vulde ze aan uit de rapporten.
//   play    speeltijd in ms (zie markSeen(): enkel terwijl het spel zichtbaar open staat en je iets doet)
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
//   cmd     slagen tegen een andere stad, in open veld of om de heuvelstad die je zelf bestuurde (zie command.js)
//   cmdWon  daarvan gewonnen
//   cmdPaper / cmdLost  soldaten die je in die slagen verloren had volgens de automatische berekening / in het echt verloor
//           (deze vier staan het hele seizoen in de ranglijst en in het keuzevenster)
//   gifts   grondstoffen met karavanen naar andere spelers gestuurd (aangekomen); spied = geslaagde verkenningen van andere spelers
//           (deze twee enkel voor de titels, public/shared/titles.js)
import { countUnits } from '../../public/shared/battle.js';

export const STAT_KEYS = ['play', 'att', 'attWon', 'hit', 'held', 'lost', 'killed', 'loot', 'looted', 'camps', 'vassals', 'betray', 'relics', 'cmd', 'cmdWon', 'cmdPaper', 'cmdLost', 'gifts', 'spied'];
const OK = new Set(STAT_KEYS);
// speeltijd: hooguit zoveel tussen twee getelde peilingen telt mee (langer = je was weg). De browser peilt elke 20 s en
// de server telt hooguit één keer per minuut: normaal zit er 60 à 80 s tussen, met ruimte voor één gemiste peiling.
export const PLAY_GAP = 120000;

// Verzoeken die niet uit een gewone browser komen: geen sec-fetch-mode (scripts zoals curl of python), een gestuurde
// browser (navigator.webdriver: Selenium, Puppeteer, Playwright → wd=1 van main.js) of een bekende script-user-agent.
const SCRIPT_UA = /HeadlessChrome|PhantomJS|python|curl\/|wget|^node$|undici|axios|okhttp|Go-http|Java\/|libwww|httpclient/i;
export function oddClient(request, url) {
  const ua = request.headers.get('user-agent') || '';
  return !ua || !request.headers.get('sec-fetch-mode') || url.searchParams.get('wd') === '1' || SCRIPT_UA.test(ua);
}

// Logboek van verzoeken die niet uit een gewone browser komen (odd_*, beheer): een GET hooguit één keer per minuut, een
// actie (POST) altijd. tag = bv. 'geweigerd' (zie handle() in routes.js). Geeft de stukken van de UPDATE terug.
export function oddSets(p, { request, url, path, now, tag = '' }) {
  const fresh = (p.odd_at || 0) < now - 60000;
  if (!fresh && request.method === 'GET') return { sets: [], args: [] };
  let log = [];
  try { log = JSON.parse(p.odd_log || '[]'); } catch { /* opnieuw beginnen */ }
  if (!Array.isArray(log)) log = [];
  const e = [now, `${request.method} ${path}${url.search}`.slice(0, 120)];
  if (tag) e.push(tag);
  log.push(e);
  const sets = ['odd_at = ?', 'odd_ua = ?', 'odd_log = ?'];
  if (fresh) sets.push('odd_n = odd_n + 1');
  return { sets, args: [now, (request.headers.get('user-agent') || '(geen)').slice(0, 200), JSON.stringify(log.slice(-40))] };
}

export async function noteOdd(db, p, info) {
  const { sets, args } = oddSets(p, info);
  if (sets.length) await db.prepare(`UPDATE players SET ${sets.join(', ')} WHERE id = ?`).bind(...args, p.id).run();
}

// Bij elk aangemeld verzoek, in hooguit één UPDATE (en meestal geen): last_seen (online, hooguit elke minuut), de
// speeltijd en de controle op bots (beheer). Speeltijd telt enkel bij de peiling van het spel zelf (/state met act=1:
// het spel is zichtbaar en je deed in de laatste 5 minuten iets, zie statePath() in main.js), uit een gewone browser.
// Andere verzoeken (chat, wereldkaart, slag) tellen niet: die liepen ook door als het spel onbeheerd openstond.
export async function markSeen(db, { player: p, world, request, url, path, now }) {
  const odd = oddClient(request, url);
  const sets = [];
  const args = [];
  if (path === '/state' && url.searchParams.get('act') === '1' && !odd && world && !world.ended_at && now - (p.play_at || 0) >= 60000) {
    const gap = now - (p.play_at || 0);
    sets.push('play_at = ?'); args.push(now);
    if (gap <= PLAY_GAP) { sets.push("stats = json_set(stats, '$.play', IFNULL(json_extract(stats, '$.play'), 0) + ?)"); args.push(gap); }
  }
  if (sets.length || p.last_seen < now - 60000) { sets.push('last_seen = ?'); args.push(now); }
  if (odd) {
    const o = oddSets(p, { request, url, path, now });
    sets.push(...o.sets); args.push(...o.args);
  }
  if (sets.length) await db.prepare(`UPDATE players SET ${sets.join(', ')} WHERE id = ?`).bind(...args, p.id).run();
}

// Eén UPDATE per speler: gevechtspunten (kill_pts) en statistieken samen, zodat een gevecht geen extra D1-query's kost.
export async function tally(db, playerId, pts, d = {}) {
  const st = tallyStmt(db, playerId, pts, d);
  if (st) await st.run();
}
// dezelfde opdracht, nog niet uitgevoerd (voor db.batch), of null als er niets te tellen valt
export function tallyStmt(db, playerId, pts, d = {}) {
  if (!playerId) return null;
  const p = Math.max(0, Math.round(pts || 0));
  const keys = Object.keys(d).filter((k) => OK.has(k) && Math.round(d[k] || 0) > 0);
  if (!p && !keys.length) return null;
  let sql = 'UPDATE players SET kill_pts = kill_pts + ?';
  if (keys.length) sql += `, stats = json_set(stats, ${keys.map((k) => `'$.${k}', IFNULL(json_extract(stats, '$.${k}'), 0) + ?`).join(', ')})`;
  return db.prepare(`${sql} WHERE id = ?`).bind(p, ...keys.map((k) => Math.round(d[k])), playerId);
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

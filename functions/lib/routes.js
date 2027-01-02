import { json, readJson, int, wrapDb, GameError } from './http.js';
import { vapidKeys, validPushEndpoint, notifyAll, notifyAttack, notifyPlayer, markChat, notifyChats, tellNews, choiceKey } from './push.js';
import { botTick, ensureBots, BOT_MAX } from './bots.js';
import { relocateTeam } from './relocate.js';
import { visitTown } from './visit.js';
import { removePlayers } from './remove.js';
import { vassalTies } from './vassal.js';
import { markSeen, parseStats, oddClient, noteOdd } from './stats.js';
import { cmdRecord, kingPick, setMarchMode } from './command.js';
import { HUMAN, guardOf, turnstileSite, verifyTurnstile, humanOk, humanAsk, noteHumanMiss } from './human.js';
import { chooseTitle, giveTitle, myTitles, parseTitles, seenTitles, titlesView } from './titles.js';
import { settleSeason, standings } from './season.js';
import { switchClan, inviteToClan, requestClan, answerInvite, kickTraitor, clanInfo, freeSlot, FIXED_CLANS } from './clan.js';
import { challengeFriendly, answerFriendly, notifyChallenge, notifyAccepted, skipWait } from './friendly.js';
import {
  hillTick, activeHill, insertHillAttack, hillAttackLimit, isVassal, recallHill, moveRelic, cancelRelic, chooseRelic, hillPublic, hillBoard, relicRows, hillTimes, hillEndAt,
  hillNext, endSeason,
} from './hill.js';
import {
  questTick, questPublic, questRows, marchToQuest, chooseCommander, recallQuest, planQuests, stopQuests, hurryQuest, teamBuffs, QUEST_ARMY, withQuestArmy,
} from './quest.js';
import { xmasTick, xmasPublic, marchToXmas, startXmas, stopXmas, skipXmas, xmasTitle } from './xmas.js';
import {
  hashPassword, newSalt, safeEqual, createSession, renewSession, sessionCookie, clearCookie, getSessionPlayer,
  destroySession, validateName, validatePassword,
} from './auth.js';
import {
  getWorld, phaseOf, worldTimes, peaceEnd, peaceBlock, loadTown, mutateTown, processDue, travelMs, awayPop, awayInfo, awayPops,
  battleView, setBattleMode, battleOrder, battleRows, battleList, startPractice, startRaid,
  freshCampState, loadReplay, turnBack, takeSupport, leaderMessage,
} from './game.js';
import {
  newTownState, advance, doBuild, doUpgrade, doTrain, doAssign, setRally, doTrade, doHarvest, bLevel, publicSummary, doResearch,
  totalVillagers, unitsPop, ensureTerritory, settleBuilds, fieldHot, fieldReach, limitFights, doFieldSend, doFieldOrder, doFieldSplit, doFieldJoin,
  doBuyLot, doPlaceWalls, doRemoveWalls, doPlaceGate, doDemolish, doMove, doRotate, doMoveWalls, doBoat, doDismiss, doCancelTrain, VILL_JOBS,
  doRepairWall, doFixBreach, homePop, popCap,
  tradeWait, noteTrade,
} from '../../public/shared/sim.js';
import { armyOf } from '../../public/shared/titles.js';
import { slowestSpeed, countUnits, interceptPlan } from '../../public/shared/battle.js';
import { marchRow, GoneError } from './atomic.js';
import { tries, changePassword, logoutOthers, resetPassword } from './account.js';
import { drawCiv, prevCivs, PREV_KEY, SEASON_MIN_MS } from './civdraw.js';
import { generateTerrain, lazyTerrain, generateCamps, teamRegion, findSpot, clanSeats } from '../../public/shared/worldgen.js';
import {
  RES, UNITS, ARMY_UNITS, MARCH_UNITS, MARKET, shipMax, CIV_IDS, TEAM_NAMES, TEAM_COLORS, MAX_TEAMS, WORLD_SIZE, CAMP_EXTRA, JOBS, CLAN, fmtDuration, INTERCEPT, HILL, campNow,
  seasonRules, SEASON_V, LOYALTY, CURFEW, curfewFor, hourText, buffMult, QUEST,
  SKIRMISH,
} from '../../public/shared/rules.js';

const routes = [];
// zo lang mag de laatste beurt van de cron-worker geleden zijn om te zeggen dat hij draait
export const CRON_STALE = 3 * 60000;
export const MAINTENANCE = 'Even onderhoud aan de server. Binnen een paar minuten kun je verder spelen; je verliest niets.';
const NO_BROWSER = 'Dit spel werkt enkel in een gewone browser (Chrome, Safari, Firefox, Edge). Werk je browser bij en laad opnieuw.';
const route = (method, path, opts, fn) => routes.push({ method, path, ...opts, fn });

export async function handle(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api/, '') || '/';
  const now = Date.now();
  try {
    if (!env.DB) throw new GameError('Geen database gekoppeld (binding "DB" ontbreekt).', 500);
    const db = wrapDb(env.DB);
    const r = routes.find((x) => x.method === request.method && x.path === path);
    if (!r) return json({ error: 'Niet gevonden.' }, 404);
    // Een spel dat al openstond van vóór de update van 3/12 kent de heuvelstad niet en weet niet dat het opnieuw moet laden.
    // Nieuwe code vraagt /state altijd met ?v= (api.js, index.html); de peiling van die oude code krijgt 401 en laadt zichzelf
    // dan opnieuw. Enkel voor browsers (sec-fetch-mode); latere updates ziet het spel zelf via /version.txt (main.js).
    if (path === '/state' && request.method === 'GET' && !url.searchParams.has('v') && request.headers.get('sec-fetch-mode')) {
      return json({ error: 'Er is een nieuwe versie van het spel: even opnieuw laden.', stale: true }, 401);
    }
    // later(p): werk na het antwoord (meldingen e.d.), met een eigen database-teller
    const later = (fn) => { const p = fn(wrapDb(env.DB)).catch((e) => console.error('later', e && e.message)); if (context.waitUntil) context.waitUntil(p); return p; };
    const ctx = { request, env, db, url, now, later };
    if (r.admin) {
      const key = request.headers.get('x-admin-key') || '';
      if (!env.ADMIN_KEY) throw new GameError('ADMIN_KEY is niet ingesteld op de server.', 500);
      if (!safeEqual(key, env.ADMIN_KEY)) { // (een rem op raden; met de juiste sleutel kost het geen vraag)
        const t = await tries(db, request, 'admin', now); await t.fail();
        throw new GameError('Verkeerde beheerderssleutel.', 403);
      }
      return await r.fn(ctx);
    }
    // de wereld en de speler in één rondreis (ze hangen niet van elkaar af)
    const [world0, player0] = await Promise.all([getWorld(db), r.auth ? getSessionPlayer(db, request, now) : null]);
    ctx.world = world0;
    // onderhoud (de database wordt gekopieerd, zie scripts/deploy.sh): niets lezen of schrijven; de browser probeert later opnieuw
    if (ctx.world && ctx.world.maintenance) {
      return json({ error: MAINTENANCE, maintenance: true }, 503, { 'retry-after': '30' });
    }
    if (!ctx.world && !r.noWorld) throw new GameError('Er is nog geen wereld aangemaakt. Open /admin.html.', 503);
    // menscontrole (human.js): enkel gewone browsers, en een sessie moet om de 30 min bevestigen dat er een mens speelt
    const guard = guardOf(ctx.world, url);
    ctx.guard = guard;
    const odd = guard.strict && oddClient(request, url);
    if (odd && !r.auth) return json({ error: NO_BROWSER }, 403);
    // het seizoen is gedaan: één keer de titels uitdelen en de eindstand bewaren (season.js)
    if (r.auth && ctx.world && ctx.world.ended_at && !ctx.world.settled_at) await settleSeason(db, ctx.world, now).catch((e) => console.error('seizoen', e && e.stack));
    if (r.auth) {
      ctx.player = player0;
      if (!ctx.player) throw new GameError('Je bent niet aangemeld.', 401);
      if (odd) {
        await noteOdd(db, ctx.player, { request, url, path, now, tag: 'geweigerd' });
        return json({ error: NO_BROWSER }, 403);
      }
      if (guard.human && !r.anyHuman && !humanOk(ctx.player, now)) {
        await noteHumanMiss(db, ctx.player, now);
        return json(humanAsk(ctx.player, env), 428);
      }
      // online (last_seen), speeltijd en controle op bots: hooguit één UPDATE, zie markSeen() in stats.js
      await markSeen(db, { player: ctx.player, world: ctx.world, request, url, path, now });
    }
    // Draait de cron-worker (elke minuut, world.cron_at), dan doet die de bots, de meldingen, de vazallen en de meeste
    // aangekomen legers; een gewoon verzoek verwerkt dan enkel nog hooguit 2 legers van of naar deze speler.
    // Zo blijft elk verzoek ruim binnen de ±10 ms CPU van het gratis plan. Zonder cron: alles zoals vroeger.
    const cronOk = !!(ctx.world && ctx.world.cron_at && now - ctx.world.cron_at < CRON_STALE);
    if (ctx.world && r.process !== false && !ctx.world.ended_at) {
      if (cronOk) {
        if (ctx.player && ctx.player._town) await processDue(db, ctx.world, now, 14, { max: 2, light: true, mine: { player: ctx.player.id, town: ctx.player._town } });
      } else if (!ctx.world.ended_at) {
        await processDue(db, ctx.world, now);
        // Koning van de Heuvel (zonder cron-worker): nieuwe heuvelstad, einde van een ronde, relikwieën onderweg
        if (db.ctx.count < 30) await hillTick(db, ctx.world, now).catch((e) => console.error('heuvel', e && e.stack));
        if (ctx.world.quests === 1 && db.ctx.count < 24) await questTick(db, ctx.world, now).catch((e) => console.error('uitdaging', e && e.stack));
        if (ctx.world.xmas === 1 && db.ctx.count < 20) await xmasTick(db, ctx.world, now).catch((e) => console.error('kerst', e && e.stack));
        // meldingen 'leger komt bijna aan' en 'bouwer vrij' (vangnet als de cron-worker niet draait)
        if (context.waitUntil) context.waitUntil(notifyAll(wrapDb(env.DB), now, 2, ctx.world).catch((e) => console.error('notify', e && e.message)));
      }
    }
    if (r.active) {
      const phase = phaseOf(ctx.world, now);
      if (phase === 'lobby') throw new GameError('Het spel is nog niet begonnen.');
      // een clan heeft 4 relikwieën: het spel is gedaan
      if (ctx.world.ended_at) {
        throw new GameError(ctx.world.winner_name ? `Het spel is gedaan: ${ctx.world.winner_name} won met ${HILL.relics} ${seasonRules(ctx.world).relicScoreMs ? 'relikwiepunten' : 'relikwieën'}.`
          : 'Het seizoen is afgesloten (zonder winnaar): je kan nog rondkijken en chatten, maar niets meer doen.');
      }
    }
    const res = await r.fn(ctx);
    // iemand trok zich terug (onderweg of uit een live slag): de anderen krijgen een melding op hun gsm
    if (db.ctx.news.length) later((d) => tellNews(d, db.ctx.news, now));
    // computerspelers: zonder cron-worker komt bij gewone verzoeken telkens één bot aan de beurt (na het antwoord)
    if (!cronOk && ctx.world && !ctx.world.ended_at && r.process !== false && db.ctx.count <= 18) {
      const bt = botTick(db, ctx.world, now).catch((e) => console.error('bot', e && e.stack));
      if (context.waitUntil) context.waitUntil(bt); else await bt;
    }
    return res;
  } catch (e) {
    if (e instanceof GameError) return json({ error: e.message }, e.status || 400);
    // onzin in plaats van een getal of tekst (bv. een object met een eigen 'toString'): geen fout van de server
    if (e instanceof TypeError && /primitive value/.test(e.message)) return json({ error: 'Ongeldig verzoek.' }, 400);
    console.error(e && e.stack);
    return json({ error: 'Serverfout: ' + (e && e.message) }, 500);
  }
}

function worldInfo(w, now) {
  const times = worldTimes(w);
  return {
    ...times, phase: phaseOf(w, now), speed: w.speed, teamSize: w.team_size, size: w.size, seed: w.seed,
    needsCode: !!w.join_code,
    // regels van dit seizoen (heuvelsteden per week, relikwieën verborgen, wachttijden bij verplaatsen)
    rules: seasonRules(w),
    xmas: w.xmas || 0, // kerstverhaal: 0 = uit, 1 = bezig, 2 = elke clan is klaar
    quests: w.quests || 0, // clanuitdagingen: 0 = uit, 1 = bezig, 2 = alle rondes gespeeld
    ended: w.ended_at ? { at: w.ended_at, teamId: w.winner_team, name: w.winner_name } : null,
  };
}

async function myTown(ctx) {
  const t = await ctx.db.prepare('SELECT id FROM towns WHERE player_id = ?').bind(ctx.player.id).first();
  if (!t) throw new GameError('Je hebt geen stad.', 404);
  return t.id;
}

// ---------- publiek ----------

route('GET', '/info', { noWorld: true, process: false }, async ({ world, now, db }) => {
  if (!world) return json({ world: null, now });
  const count = await db.prepare('SELECT COUNT(*) AS c FROM players').first();
  return json({ world: worldInfo(world, now), players: count.c, now });
});

// Twee vaste clans (seizoen 4, seasonRules(world).clans): wie inschrijft, komt in de kleinste clan (even groot: willekeurig) en
// krijgt een vrije plaats op de cirkel, in de helft van zijn clan (clanSeats). Zitten beide clans vol, dan is de wereld vol.
async function fixedClanSpot(db, world, terrain, name, prev) {
  const load = async () => (await db.prepare('SELECT t.id, t.slot, COUNT(p.id) AS c FROM teams t LEFT JOIN players p ON p.team_id = t.id WHERE t.slot IN (0, 1) GROUP BY t.id ORDER BY t.slot').all()).results;
  let teams = await load();
  for (const slot of [0, 1]) {
    if (teams.some((t) => t.slot === slot)) continue;
    await db.prepare('INSERT INTO teams (slot, name, color) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM teams WHERE slot = ?)').bind(slot, TEAM_NAMES[slot], TEAM_COLORS[slot], slot).run();
  }
  if (teams.length < 2) teams = await load();
  const least = Math.min(...teams.map((t) => t.c));
  if (least >= world.team_size) throw new GameError(`De wereld is vol: beide clans hebben al ${world.team_size} spelers.`);
  const cand = teams.filter((t) => t.c === least);
  const team = cand[Math.floor(Math.random() * cand.length)];
  const towns = (await db.prepare("SELECT t.x, t.y, json_extract(t.state, '$.civ') AS civ, COALESCE(a.login, p.name) AS name FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN accounts a ON a.id = p.account_id").all()).results; // (name = login: zo herkent de loting wie vorig seizoen welk volk had)
  const taken = [...towns, ...(await db.prepare('SELECT x, y FROM camps').all()).results];
  const seats = clanSeats(world.seed, world.size, team.slot, world.team_size);
  const free = (q) => towns.reduce((m, t) => Math.min(m, Math.hypot(t.x - q.x, t.y - q.y)), Infinity);
  const seat = seats.find((q) => free(q) >= CLAN_SEAT) || [...seats].sort((a, b) => free(b) - free(a))[0];
  const spot = findSpot(terrain, seat.x, seat.y, taken, 3.5);
  if (!spot) throw new GameError('De wereld is vol.');
  return { team, spot, civ: drawCiv(towns.map((t) => t.civ), prev, name, towns.map((t) => t.name)) };
}
const CLAN_SEAT = 5; // een plaats op de cirkel is bezet als er zo dichtbij (tegels) al een stad ligt

// zonder vaste clans: automatisch koppelen, clanleden naast elkaar
async function autoClanSpot(db, world, terrain) {
  // automatisch koppelen: vul eerst een team dat al spelers heeft, maak anders een nieuw team
  const all = (await db.prepare(
    'SELECT t.id, t.slot, t.founder, COUNT(p.id) AS c, COALESCE(SUM(p.bot), 0) AS b FROM teams t LEFT JOIN players p ON p.team_id = t.id GROUP BY t.id ORDER BY t.slot',
  ).all()).results;
  // clans van computerspelers zijn enkel voor bots; een clan die een speler zelf stichtte, vult het spel niet aan
  const teams = all.filter((t) => !t.b && t.founder == null);
  let team = null;
  const open = teams.filter((t) => t.c < world.team_size);
  const slot = freeSlot(all);
  if (open.length) {
    const most = Math.max(...open.map((t) => t.c));
    const cand = open.filter((t) => t.c === most);
    team = cand[Math.floor(Math.random() * cand.length)];
  } else if (slot >= 0) {
    const ins = await db.prepare('INSERT INTO teams (slot, name, color) VALUES (?, ?, ?)')
      .bind(slot, TEAM_NAMES[slot], TEAM_COLORS[slot]).run();
    team = { id: ins.meta.last_row_id, slot, c: 0 };
  } else {
    if (!teams.length) throw new GameError('De wereld is vol.');
    const least = Math.min(...teams.map((t) => t.c));
    team = teams.find((t) => t.c === least);
  }

  // plaats de stad in het gebied van het team (heeft het al leden, dan bij hen: na wissels liggen die niet altijd daar)
  const mid = team.c ? await db.prepare('SELECT AVG(t.x) AS x, AVG(t.y) AS y FROM towns t JOIN players p ON p.id = t.player_id WHERE p.team_id = ?').bind(team.id).first() : null;
  const region = mid && mid.x != null ? { x: mid.x, y: mid.y } : teamRegion(world.seed, world.size, team.slot);
  const taken = [
    ...(await db.prepare('SELECT x, y FROM towns').all()).results,
    ...(await db.prepare('SELECT x, y FROM camps').all()).results,
  ];
  const ang = (team.c / Math.max(2, world.team_size)) * Math.PI * 2 + team.slot;
  const spot = findSpot(terrain, region.x + Math.cos(ang) * 3.5, region.y + Math.sin(ang) * 3.5, taken, 4)
    || findSpot(terrain, world.size / 2, world.size / 2, taken, 3);
  if (!spot) throw new GameError('De wereld is vol.');
  return { team, spot };
}

// Een account (loginnaam, wachtwoord, titels) blijft bestaan over de seizoenen; een speler (naam in het spel, stad, clan) hoort bij één
// wereld. Loginnaam en naam in het spel mogen verschillen. Aanmelden kan met allebei: niemand mag een naam kiezen die een ander als login heeft.
const findAccount = (db, name) => db.prepare(
  'SELECT * FROM accounts WHERE login = ?1 OR id = (SELECT account_id FROM players WHERE name = ?1) ORDER BY login = ?1 DESC LIMIT 1',
).bind(name).first();
const passOk = async (acc, pw) => safeEqual(await hashPassword(String(pw || ''), acc.salt), acc.pass_hash);

// Inschrijven in deze wereld. name + password = het account (bestaat het al, dan moet het wachtwoord kloppen), playerName = de naam in
// het spel (leeg = dezelfde als vorige keer, of de loginnaam), townName = de naam van de stad.
route('POST', '/register', { process: false }, async ({ request, env, db, world, now }) => {
  const body = await readJson(request);
  if (world.join_code && !safeEqual(String(body.joinCode || '').trim(), world.join_code)) {
    throw new GameError('Verkeerde deelnamecode.');
  }
  const login = validateName(body.name);
  const pw = String(body.password || '');
  const acc = await db.prepare('SELECT * FROM accounts WHERE login = ?').bind(login).first();
  if (!acc) validatePassword(body.password);
  const t = acc ? await tries(db, request, login, now) : null;
  if (acc && !(await passOk(acc, pw))) { await t.fail(); throw new GameError('Die naam is al bezet. Is dit jouw account? Meld je dan aan met je eigen wachtwoord.'); }
  const name = validateName(String(body.playerName || '').trim() || (acc && acc.name) || login);
  // geen stuurtekens of < > (het spel toont namen al veilig, maar zo kan er zeker geen HTML in een stadsnaam)
  let townName = typeof body.townName === 'string' ? body.townName.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '';
  if (townName.length < 2) townName = `Burcht van ${name}`;
  const salt = acc ? acc.salt : newSalt();
  let terrain = null; let hash = acc ? acc.pass_hash : null; // rekenwerk: pas als de naam vrij is en er nog plaats is
  // Clan, plek en volk hangen af van wie er al is. Schrijven er twee tegelijk in, dan lukt enkel de eerste: de speler wordt maar
  // toegevoegd als er intussen niemand bij kwam (n), samen met zijn account en zijn stad (één batch). De tweede kijkt opnieuw wat er nog vrij is.
  let pid = 0;
  for (let i = 0; i < 6 && !pid; i++) {
    const cur = await db.prepare(
      `SELECT (SELECT COUNT(*) FROM players) AS n, (SELECT id FROM players WHERE name = ?1) AS dup, (SELECT id FROM accounts WHERE login = ?1 AND login != ?2) AS other,
         (SELECT id FROM players WHERE account_id = ?3) AS here, COALESCE((SELECT id FROM accounts WHERE login = ?2 AND id != ?3), (SELECT id FROM players WHERE name = ?2 AND IFNULL(account_id, -1) != ?3)) AS taken, (SELECT v FROM config WHERE k = ?4) AS prev`,
    ).bind(name, login, acc ? acc.id : 0, PREV_KEY).first();
    if (cur.here) throw new GameError('Je speelt al mee in deze wereld: meld je aan.');
    if (cur.dup || cur.other || cur.taken) throw new GameError('Die naam is al bezet.');
    terrain ??= lazyTerrain(world.seed, world.size);
    const at = seasonRules(world).clans ? await fixedClanSpot(db, world, terrain, login, prevCivs(cur.prev)) : await autoClanSpot(db, world, terrain);
    hash ??= await hashPassword(pw, salt);
    // het gelote volk, anders het gekozen volk (of een willekeurig als er niets gekozen is)
    const civ = at.civ || (CIV_IDS.includes(body.civ) ? body.civ : CIV_IDS[Math.floor(Math.random() * CIV_IDS.length)]);
    const state = newTownState(Math.max(now, world.start_at), civ);
    const buffs = world.quests ? await teamBuffs(db, at.team.id) : null; // wat zijn clan al won in de clanuitdagingen
    if (buffs) state.buffs = buffs;
    await db.batch([
      acc ? db.prepare('UPDATE accounts SET name = ? WHERE id = ? AND (SELECT COUNT(*) FROM players) = ?').bind(name, acc.id, cur.n)
        : db.prepare('INSERT INTO accounts (login, pass_hash, salt, name, created_at) SELECT ?, ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM players) = ?').bind(login, hash, salt, name, now, cur.n),
      db.prepare('INSERT INTO players (name, pass_hash, salt, team_id, created_at, last_seen, account_id) SELECT ?, ?, ?, ?, ?, ?, (SELECT id FROM accounts WHERE login = ?) WHERE (SELECT COUNT(*) FROM players) = ?')
        .bind(name, hash, salt, at.team.id, now, now, login, cur.n),
      db.prepare('INSERT INTO towns (player_id, name, x, y, state) SELECT id, ?, ?, ?, ? FROM players WHERE name = ? AND salt = ?')
        .bind(townName, at.spot.x, at.spot.y, JSON.stringify(state), name, salt),
    ]);
    const made = await db.prepare('SELECT id FROM players WHERE name = ? AND salt = ?').bind(name, salt).first();
    if (made) pid = made.id;
  }
  if (!pid) throw new GameError('Er schrijven net veel spelers tegelijk in. Probeer het nog eens.', 503);
  // met Turnstile moet ook een nieuwe sessie eerst de menscontrole doen (een script dat aanmeldt, raakt zo niet binnen)
  const sess = await createSession(db, pid, now, turnstileSite(env) ? 0 : now);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(sess.token, request) });
});

route('POST', '/login', { process: false }, async ({ request, env, db, now }) => {
  const body = await readJson(request);
  const name = String(body.name || '').trim();
  const t = await tries(db, request, name, now); // een rem op het raden van wachtwoorden (account.js)
  let acc = await findAccount(db, name);
  // wie inschreef met de vorige versie van het spel (net tijdens de update) heeft nog geen account: alsnog maken
  const old = acc ? null : await db.prepare('SELECT * FROM players WHERE name = ? AND bot = 0 AND account_id IS NULL').bind(name).first();
  if (!(acc || old) || !(await passOk(acc || old, body.password))) { await t.fail(); throw new GameError('Naam of wachtwoord klopt niet.', 401); }
  await t.ok();
  if (old) {
    await db.batch([
      db.prepare('INSERT OR IGNORE INTO accounts (login, pass_hash, salt, name, created_at) VALUES (?, ?, ?, ?, ?)').bind(old.name, old.pass_hash, old.salt, old.name, old.created_at),
      db.prepare('UPDATE players SET account_id = (SELECT id FROM accounts WHERE login = ? AND salt = ?) WHERE id = ?').bind(old.name, old.salt, old.id),
    ]);
    acc = await findAccount(db, name);
  }
  const p = await db.prepare('SELECT id FROM players WHERE account_id = ?').bind(acc.id).first();
  // het account klopt, maar speelt nog niet mee in deze wereld (een nieuw seizoen): de browser vraagt een naam en een stad (/register)
  if (!p) return json({ ok: true, join: true, login: acc.login, name: acc.name || acc.login, titles: Object.keys(parseTitles(acc.titles)).length });
  await db.prepare('DELETE FROM sessions WHERE player_id = ? AND expires_at < ?').bind(p.id, now).run();
  const sess = await createSession(db, p.id, now, turnstileSite(env) ? 0 : now);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(sess.token, request) });
});

// je wachtwoord wijzigen (old, password): de andere toestellen worden afgemeld
route('POST', '/password', { auth: true, process: false }, async ({ db, request, player, now }) => {
  const body = await readJson(request);
  await changePassword(db, request, player, body.old, body.password, now);
  return json({ ok: true });
});
// overal afmelden, behalve op dit toestel
route('POST', '/logout/others', { auth: true, process: false }, async ({ db, player }) => json({ ok: true, n: await logoutOthers(db, player) }));

route('POST', '/logout', { process: false, noWorld: true }, async ({ request, db }) => {
  await destroySession(db, request);
  return json({ ok: true }, 200, { 'set-cookie': clearCookie() });
});

// ---------- spelstatus ----------

route('GET', '/state', { auth: true }, async (ctx) => {
  const { db, world, player, now } = ctx;
  // chatmeldingen die nog moeten uitgaan: wie peilt, verstuurt er een paar (de cron doet er elke minuut ook enkele;
  // zonder cron doet notifyAll in handle() dit al)
  if (world.cron_at && now - world.cron_at < CRON_STALE) ctx.later((d) => notifyChats(d, now));
  // Alles wat we nodig hebben in één rondreis naar de database (db.many; tot 1/1 waren het er elf na elkaar).
  const teamCh = `team:${player.team_id}`;
  const seenW = Math.max(0, int(ctx.url.searchParams.get('cw')));
  const seenT = Math.max(0, int(ctx.url.searchParams.get('ct')));
  const [rTown, rMarches, rHere, rMine, rCounts, rBattles, rVassals, rHill, rRelics, rHs, rQuests] = await db.many([
    // mijn stad en clan
    db.prepare(
    'SELECT t.*, tm.name AS team_name, tm.color AS team_color FROM towns t LEFT JOIN teams tm ON tm.id = ? WHERE t.player_id = ?',
  ).bind(player.team_id, player.id),
    db.prepare(
    `SELECT m.*, p.name AS player_name, ft.name AS from_name,
            CASE WHEN m.target_kind = 'town' THEN tt.name WHEN m.target_kind = 'march' THEN 'Open veld'
                 WHEN m.target_kind = 'hill' THEN (SELECT name FROM hills WHERE id = m.target_id)
                 WHEN m.target_kind = 'quest' THEN (SELECT kind FROM quests WHERE id = m.target_id) WHEN m.target_kind = 'xmas' THEN '${xmasTitle}' ELSE 'Roverskamp' END AS to_name,
            CASE WHEN m.target_kind = 'hill' THEN (SELECT holder_player FROM hills WHERE id = m.target_id AND status = 'active') END AS king
     FROM marches m JOIN players p ON p.id = m.player_id JOIN towns ft ON ft.id = m.from_town
     LEFT JOIN towns tt ON tt.id = m.target_id AND m.target_kind = 'town'
     WHERE m.player_id = ?1 OR (m.team_id = ?2 AND (m.kind != 'scout' OR m.target_team != ?2)) OR (m.target_team = ?2 AND m.kind != 'scout')`,
  ).bind(player.id, player.team_id),
    // versterking van anderen in mijn stad, en die van mij elders
    db.prepare(
    'SELECT s.id, s.units, p.name, f.name AS fname, f.x, f.y FROM support s JOIN players p ON p.id = s.player_id LEFT JOIN towns f ON f.id = s.from_town WHERE s.host_town = (SELECT id FROM towns WHERE player_id = ?)',
  ).bind(player.id),
    db.prepare(
    'SELECT s.id, s.units, t.name, t.x, t.y FROM support s JOIN towns t ON t.id = s.host_town WHERE s.player_id = ?',
  ).bind(player.id),
    db.prepare(
    `SELECT (SELECT COUNT(*) FROM reports WHERE player_id = ? AND seen = 0) AS unseen,
            (SELECT MAX(id) FROM messages WHERE channel = 'world') AS lw,
            (SELECT MAX(id) FROM messages WHERE channel = ?) AS lt,
            (SELECT COUNT(*) FROM (SELECT 1 FROM messages WHERE channel = 'world' AND id > ? AND player_id != ? LIMIT 9)) AS nw,
            (SELECT COUNT(*) FROM (SELECT 1 FROM messages WHERE channel = ? AND id > ? AND player_id != ? LIMIT 9)) AS nt,
            (SELECT json_object('name', name, 'text', substr(text, 1, 90), 'me', player_id = ?) FROM messages WHERE channel = 'world' ORDER BY id DESC LIMIT 1) AS pw,
            (SELECT json_object('name', name, 'text', substr(text, 1, 90), 'me', player_id = ?) FROM messages WHERE channel = ? ORDER BY id DESC LIMIT 1) AS pt,
            (SELECT COUNT(*) FROM (SELECT 1 FROM dms WHERE to_id = ? AND seen = 0 LIMIT 9)) AS nd,
            (SELECT json_object('id', id, 'from', from_id, 'name', name, 'text', substr(text, 1, 90)) FROM dms WHERE to_id = ? AND seen = 0 ORDER BY id DESC LIMIT 1) AS pd,
            (SELECT COUNT(*) FROM clan_invites WHERE player_id = ? AND kind = 'invite' AND created_at > ?) AS ci,
            (SELECT COUNT(*) FROM clan_invites WHERE team_id = ? AND kind = 'request' AND created_at > ?) AS cr,
            (SELECT json_object('id', id, 'title', title, 'lost', json_extract(data, '$.mine.lost'))
               FROM (SELECT id, title, data FROM reports WHERE player_id = ? AND seen = 0 ORDER BY id DESC LIMIT 5)
               WHERE json_extract(data, '$.mine.away') = 1 ORDER BY id DESC LIMIT 1) AS pa`,
  ).bind(player.id, teamCh, seenW, player.id, teamCh, seenT, player.id, player.id, player.id, teamCh,
    player.id, player.id, player.id, now - CLAN.inviteMs, player.team_id, now - CLAN.inviteMs, player.id),
    battleRows(db, player.id, now, player.team_id),
    db.prepare(
    'SELECT v.town_id, v.until, v.next_tribute, t.name, t.x, t.y, p.name AS pname FROM vassals v JOIN towns t ON t.id = v.town_id JOIN players p ON p.id = v.player_id WHERE v.lord_player = ?',
  ).bind(player.id),
    db.prepare(
    "SELECT ht.units, h.id, h.name, h.x, h.y FROM hill_troops ht JOIN hills h ON h.id = ht.hill_id WHERE ht.player_id = ? AND h.status = 'active'",
  ).bind(player.id),
    relicRows(db, player.id),
    db.prepare(
    `SELECT h.id, h.name, h.x, h.y, h.bot, h.holder_team, h.held_since, h.times, p.name AS king, tm.name AS team, tm.color
     FROM (SELECT 1) LEFT JOIN hills h ON h.status = 'active' LEFT JOIN players p ON p.id = h.holder_player LEFT JOIN teams tm ON tm.id = h.holder_team`,
  ),
    ...(world.quests ? [questRows(db)] : []),
  ]);
  const townRow = rTown[0];
  const state = JSON.parse(townRow.state);
  ensureTerritory(state, townRow.id);
  // Vecht er iemand in zijn gebied? Dan krijgt de browser de stad zoals ze bewaard is en rekent hij het gevecht zelf verder (precies zoals de
  // server het bij het volgende bevel of seintje doet, zie /field). Voor de rest van dit antwoord telt het gevecht niet mee: dat spaart rekentijd.
  const saved = fieldHot(state) ? structuredClone(state) : null;
  if (saved) { state.terr.fights = []; for (const g of state.field) if (g.fight || (g.order && /^(boar|camp|deer)$/.test(g.order.type))) { g.fight = null; g.pending = false; g.order = null; } }
  advance(state, now, world.speed);
  const team = townRow.team_name != null ? { id: player.team_id, name: townRow.team_name, color: townRow.team_color } : null;
  const marches = rMarches.map((m) => {
    const own = m.team_id === player.team_id;
    // een aanval of verkenning op een stad van onze clan is vijandig, ook van een clanlid (verraad)
    const hostile = ((m.kind === 'attack' || m.kind === 'scout') && (m.target_kind === 'town' || m.target_kind === 'hill') && m.target_team === player.team_id && m.team_id !== (m.target_kind === 'hill' ? player.team_id : -1))
      || (m.kind === 'intercept' && m.target_team === player.team_id && m.team_id !== player.team_id); // troepen die ons leger tegemoet gaan
    // versterking, karavanen en schatting naar ons (bv. van een vazal uit een andere clan) zijn vriendelijk
    const friendly = m.player_id === player.id || (!hostile && (own || (['support', 'trade', 'tribute'].includes(m.kind) && m.target_team === player.team_id)));
    return {
      id: m.id, kind: m.kind, status: m.status, own: m.player_id === player.id, ally: friendly,
      betray: (m.kind === 'attack' || m.kind === 'scout') && m.target_kind === 'town' && m.team_id === m.target_team,
      player: m.player_name, from: { id: m.from_town, name: m.from_name, x: m.from_x, y: m.from_y },
      to: { kind: m.target_kind, id: m.target_id, name: m.target_kind === 'quest' && QUEST.kinds[m.to_name] ? QUEST.kinds[m.to_name].name : m.to_name, x: m.to_x, y: m.to_y },
      targetTeam: m.target_team, teamId: m.team_id,
      units: friendly ? JSON.parse(m.units) : null, res: friendly ? JSON.parse(m.res) : null,
      departAt: m.depart_at, arriveAt: m.arrive_at, pref: m.player_id === player.id ? m.pref_mode || null : null,
      // een aanval op mijn stad, of op de heuvelstad waar ik koning ben: ik kies als verdediger
      ...(m.kind === 'attack' && m.target_kind === 'town' && m.target_id === townRow.id ? { mine: true, defPref: m.def_mode || null }
        : m.kind === 'attack' && m.king === player.id ? { mine: true, defPref: kingPick(m.def_mode, player.id) } : {}), fought: m.fought ? 1 : 0, recalled: m.recalled || 0,
    };
  });
  // versterking van anderen in mijn stad, met hun thuisstad (voor de terugweg in het venster Versterking terugsturen)
  const supportHere = rHere.map((r) => ({ id: r.id, player: r.name, from: r.fname, x: r.x, y: r.y, units: JSON.parse(r.units) }));
  const mySupport = rMine.map((r) => ({ id: r.id, host: r.name, x: r.x, y: r.y, units: JSON.parse(r.units) }));
  // ongelezen rapporten en chat in één vraag (elke deelvraag leest via een index): het laatste bericht per kanaal (met
  // naam en tekst voor een melding) en hoeveel berichten van anderen nieuwer zijn dan wat de browser al zag (cw/ct;
  // hooguit 9 geteld = '9+', zo blijft het aantal gelezen rijen per peiling klein)
  const counts = rCounts[0];
  const unseen = { c: counts.unseen };
  const lastWorld = { last: counts.lw };
  const lastTeam = { last: counts.lt };
  const preview = (j) => { try { return j ? JSON.parse(j) : null; } catch { return null; } };
  const battles = battleList(rBattles, player.id, player.team_id);
  const vassals = rVassals.map((r) => ({ townId: r.town_id, town: r.name, player: r.pname, x: r.x, y: r.y, until: r.until, nextTribute: r.next_tribute }));
  // Koning van de Heuvel: mijn troepen in de heuvelstad en mijn relikwieën (enkel ik weet hoeveel er in mijn monument liggen)
  const hillRow = rHill[0];
  const myHill = hillRow ? { id: hillRow.id, name: hillRow.name, x: hillRow.x, y: hillRow.y, units: JSON.parse(hillRow.units) } : null;
  const relics = rRelics.map((r) => ({
    id: r.id, status: r.status, here: r.town_id === townRow.id, until: r.until, toPlayer: r.to_player, arriveAt: r.arrive_at, incoming: r.to_player === player.id,
    freeAt: r.status === 'stored' && r.stored_at ? r.stored_at + seasonRules(world).relicStayMs : null, // vanaf dan mag ze weer verplaatst worden
    scoreAt: seasonRules(world).relicScoreMs && r.status === 'stored' && r.stored_at ? r.stored_at + seasonRules(world).relicScoreMs : null, // seizoen 4: dan wordt ze een vast punt
  }));
  // de heuvelstad in het kort (balk bovenaan): wie houdt ze, hoe lang nog; of wanneer de volgende verschijnt
  const hs = rHs[0];
  const hill = hs && hs.id
    ? { id: hs.id, name: hs.name, x: hs.x, y: hs.y, bot: !!hs.bot, king: hs.king || null, team: hs.team || null, color: hs.color || null, teamId: hs.holder_team || null,
      endAt: hillEndAt({ holder_team: hs.holder_team, held_since: hs.held_since, times: JSON.parse(hs.times || '{}') }) }
    : world.ended_at ? null : hillNext(world, now);
  // clanuitdagingen: het buffbord, wat er bezig is en mijn troepen op het veld
  const quests = await questPublic(db, world, player, rQuests);
  const xmas = await xmasPublic(db, world, player, state.xm, now); // het kerstverhaal van mijn clan
  const field = quests && quests.cur.find((q) => q.troops);
  const onField = field && field.troops.find((r) => r.playerId === player.id);
  let away = 0;
  for (const m of marches) if (m.own && m.units) away += unitsPop(m.units);
  for (const s of mySupport) away += unitsPop(s.units);
  if (myHill) away += unitsPop(myHill.units);
  if (onField) away += unitsPop(onField.units);
  const army = armyOf(state.units, ...(state.field || []).map((g) => g.units), ...marches.filter((m) => m.own).map((m) => m.units), ...mySupport.map((x) => x.units), myHill && myHill.units, onField && onField.units);
  return json({
    now, world: worldInfo(world, now),
    me: { id: player.id, name: player.name, login: player._login || null, teamId: player.team_id, killPts: player.kill_pts, peaceEnd: peaceEnd(world, player), cmd: cmdRecord(parseStats(player.stats)), ...myTitles(ctx, state, army) },
    team: team && { id: team.id, name: team.name, color: team.color },
    town: { id: townRow.id, name: townRow.name, x: townRow.x, y: townRow.y, state: saved || state },
    awayPop: away, marches, supportHere, mySupport, unseenReports: unseen.c, awayFight: preview(counts.pa), battles, vassals, myHill, relics, hill, quests, xmas,
    chat: {
      world: lastWorld.last || 0, team: lastTeam.last || 0, newWorld: counts.nw || 0, newTeam: counts.nt || 0,
      lastWorld: preview(counts.pw), lastTeam: preview(counts.pt),
      // privéberichten: ongelezen (hooguit 9 geteld) en het laatste ongelezen bericht
      newDm: counts.nd || 0, lastDm: preview(counts.pd),
    },
    // uitnodigingen voor mij en verzoeken om bij mijn clan te komen (antwoord in het Team-venster)
    clan: { invites: counts.ci || 0, requests: counts.cr || 0 },
    // menscontrole (human.js): tot wanneer de bevestiging geldt; de browser verlengt stil als je bezig bent
    human: ctx.guard && ctx.guard.human ? { until: (player._human || 0) + HUMAN.ms, site: turnstileSite(ctx.env) } : null,
  });
});

// 'Speel je nog?' (human.js): bevestigen dat er een mens speelt. Met Turnstile enkel met een geldig bewijs. Altijd een
// nieuwe sessiesleutel (de oude vervalt na HUMAN.oldMs).
route('POST', '/human', { auth: true, anyHuman: true, process: false }, async ({ db, env, request, url, player, now }) => {
  const body = await readJson(request);
  if (turnstileSite(env) && !(await verifyTurnstile(env, body.token, request, url))) {
    throw new GameError('De controle lukte niet. Probeer het opnieuw.', 403);
  }
  const sess = await renewSession(db, player, now, HUMAN.oldMs);
  return json({ ok: true, until: now + HUMAN.ms }, 200, { 'set-cookie': sessionCookie(sess.token, request) });
});

route('GET', '/map', { auth: true }, async ({ db, world, player, now }) => {
  const towns = (await db.prepare(
    `SELECT t.id, t.name, t.x, t.y, t.state, p.id AS pid, p.name AS pname, p.team_id, p.last_seen, p.created_at, p.peace_until, p.bot, a.title, ${QUEST_ARMY}
     FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN accounts a ON a.id = p.account_id`,
  ).all()).results.map((r) => {
    // geen volledige advance() per stad (te veel rekentijd): enkel afgewerkte bouwwerken (tijdperk, niveaus, punten)
    const s = withQuestArmy(settleBuilds(JSON.parse(r.state), now), r);
    return {
      id: r.id, name: r.name, x: r.x, y: r.y, playerId: r.pid, player: r.pname, title: r.title || null, teamId: r.team_id, civ: s.civ,
      online: !r.bot && now - r.last_seen < 5 * 60000, bot: !!r.bot, botTier: r.bot && s.bot ? s.bot.tier || null : null,
      peaceEnd: peaceEnd(world, r), ...publicSummary(s),
    };
  });
  // roverskampen: de browser rekent zelf de groei uit (campNow met born); hurt = wie overbleef na een afgeslagen aanval, zolang
  // het kamp niet hersteld is (healAt): zo ziet iedereen dat de verslagen rovers weg zijn. Verslagen kampen zijn weg.
  const camps = [];
  for (const c of (await db.prepare('SELECT id, x, y, level, state FROM camps').all()).results) {
    const s = JSON.parse(c.state);
    if (s.dead) continue;
    const cn = campNow(c.level, s, now, world.speed);
    camps.push({ id: c.id, x: c.x, y: c.y, level: c.level, born: cn.born, ...(cn.healAt ? { healAt: cn.healAt, hurt: s.hurt } : {}), ...(s.extra ? { extra: s.extra } : {}) });
  }
  const teams = (await db.prepare('SELECT id, name, color, slot FROM teams').all()).results;
  const hill = await hillPublic(db, world, player, now);
  return json({ now, towns, camps, teams, hill });
});

route('GET', '/team', { auth: true }, async ({ db, world, player, now }) => {
  const rows = (await db.prepare(
    `SELECT t.id, t.name, t.x, t.y, t.state, p.id AS pid, p.name AS pname, p.last_seen, p.kill_pts, p.traitor_at, p.bot, a.title, ${QUEST_ARMY}
     FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN accounts a ON a.id = p.account_id WHERE p.team_id = ?`,
  ).bind(player.team_id).all()).results;
  const away = await awayPops(db, rows.map((r) => r.pid));
  const members = rows.map((r) => {
    const s = JSON.parse(r.state);
    ensureTerritory(s, r.id);
    advance(s, now, world.speed);
    const res = {};
    for (const k of RES) res[k] = Math.floor(s.res[k]);
    // bevolking zoals bovenaan in zijn eigen stad: thuis + onderweg/elders, tegen de ruimte (stadscentrum + huizen)
    const out = away[r.pid] || 0;
    const pop = { used: homePop(s) + out, cap: popCap(s), away: out };
    return {
      townId: r.id, town: r.name, x: r.x, y: r.y, playerId: r.pid, player: r.pname, title: r.title || null, me: r.pid === player.id,
      lastSeen: r.last_seen, killPts: r.kill_pts, res, units: s.units, villagers: totalVillagers(s), bot: !!r.bot, pop,
      // viel de laatste dagen een clanlid aan: de clan kan hem buitenzetten
      traitor: !!(r.traitor_at && now - r.traitor_at < CLAN.traitorMs),
      ...publicSummary(withQuestArmy({ ...s }, r)), // (dezelfde punten als op de kaart)
    };
  });
  return json({ members, clan: await clanInfo(db, world, player, now) });
});

// op bezoek: het dorp van een clanlid bekijken (enkel kijken; verwerkt en bewaart niets)
route('GET', '/visit', { auth: true, process: false }, async ({ db, world, player, now, url }) => json(await visitTown(db, world, player, int(url.searchParams.get('town')), now)));

// ---------- clans: verlaten, uitnodigen, toetreding vragen, antwoorden, een verrader buitenzetten ----------

route('POST', '/clan/leave', { auth: true, process: false }, async ({ db, world, player, request, now }) => {
  const body = await readJson(request);
  const team = await switchClan(db, world, player, null, now, { self: true, name: body.name });
  return json({ ok: true, team, msg: `Je hebt ${team.left} verlaten. Je zit nu alleen in ${team.name}.` });
});

route('POST', '/clan/invite', { auth: true, process: false }, async ({ db, world, player, request, now }) => {
  const body = await readJson(request);
  return json({ ok: true, ...(await inviteToClan(db, world, player, int(body.player), now)) });
});

route('POST', '/clan/request', { auth: true, process: false }, async ({ db, world, player, request, now }) => {
  const body = await readJson(request);
  return json({ ok: true, ...(await requestClan(db, world, player, int(body.team), now)) });
});

route('POST', '/clan/answer', { auth: true, process: false }, async ({ db, world, player, request, now }) => {
  const body = await readJson(request);
  return json({ ok: true, ...(await answerInvite(db, world, player, int(body.id), body.accept === true, now)) });
});

route('POST', '/clan/kick', { auth: true, process: false }, async ({ db, world, player, request, now }) => {
  const body = await readJson(request);
  return json({ ok: true, ...(await kickTraitor(db, world, player, int(body.player), now)) });
});

route('GET', '/leaderboard', { auth: true }, async ({ db, world, now }) => {
  const { players: all, teams } = await standings(db, now); // season.js: dezelfde stand als bij de afsluiting
  const players = all.map(({ id, account, stats, ...p }) => ({
    ...p,
    // het seizoensoverzicht (speeltijd, aanvallen, verliezen, buit, ...) pas als het spel gedaan is
    ...(world.ended_at ? { stats } : {}),
    cmd: p.bot ? null : cmdRecord(stats), // slagen tegen spelers die hij zelf bestuurde (altijd te zien)
  }));
  // seizoensoverzicht: fightsFrom / playFrom = vanaf wanneer gevechten en speeltijd geteld zijn, als dat na de start was
  // (de wereld van december 2026 kreeg de tellers pas onderweg, zie migratie 0023); null = het hele seizoen
  const after = (v) => (v && v > world.start_at ? v : null);
  const season = world.ended_at ? { fightsFrom: after(world.stats_from), playFrom: after(world.play_from), end: world.ended_at } : null;
  return json({ players, teams, phase: phaseOf(world, now), hill: await hillBoard(db, world, now), season });
});

// ---------- titels (titles.js) ----------

route('GET', '/titles', { auth: true, process: false }, async ({ db, world, player }) => json(await titlesView(db, world, player)));

route('POST', '/title', { auth: true, process: false }, async ({ db, player, request }) => {
  const body = await readJson(request);
  return json({ ok: true, title: await chooseTitle(db, player, body.id == null ? null : String(body.id)) });
});

route('POST', '/titles/seen', { auth: true, process: false }, async ({ db, player, now }) => { await seenTitles(db, player, now); return json({ ok: true }); });

// ---------- acties in de eigen stad ----------

async function townAction(ctx, fn) {
  const id = await myTown(ctx);
  const { town } = await mutateTown(ctx.db, ctx.world, id, ctx.now, fn);
  return json({ ok: true, state: town.state });
}

route('POST', '/build', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doBuild(s, String(body.type), int(body.x, -1), int(body.y, -1), ctx.now, ctx.world.speed, body.r === undefined ? 0 : int(body.r, -1)));
});

// gebouw verplaatsen (gratis, naar vrije bouwgrond)
route('POST', '/move', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doMove(s, int(body.id), int(body.x, -9999), int(body.y, -9999), body.r === undefined ? undefined : int(body.r, -1)));
});

// gebouw op zijn plek draaien (r = 0-3 kwartslagen met de klok mee)
route('POST', '/rotate', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doRotate(s, int(body.id), int(body.r, -1)));
});

// muurstukken of een poort verplaatsen (gratis)
route('POST', '/walls/move', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const tiles = Array.isArray(body.tiles) ? body.tiles.slice(0, 200).map((t) => (Array.isArray(t) ? [int(t[0], -9999), int(t[1], -9999)] : [-9999, -9999])) : [];
  return townAction(ctx, (s) => doMoveWalls(s, tiles, int(body.dx, 0), int(body.dy, 0)));
});

// gebouw afbreken (een deel van de kosten komt terug)
route('POST', '/demolish', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  // een monument met een relikwie (of een relikwie op komst) breek je niet af
  const rel = await ctx.db.prepare("SELECT COUNT(*) AS c FROM relics WHERE (player_id = ? AND status IN ('stored', 'prep', 'carried', 'choose')) OR to_player = ?").bind(ctx.player.id, ctx.player.id).first();
  if (rel.c) {
    return townAction(ctx, (s) => {
      const b = s.buildings.find((x) => x.id === int(body.id));
      if (b && b.type === 'monument') throw new GameError('In je monument ligt een relikwie (of er is er een op komst): dat breek je niet af.');
      return doDemolish(s, int(body.id));
    });
  }
  return townAction(ctx, (s) => doDemolish(s, int(body.id)));
});

// poort in de stadsmuur (op een muurstuk of in een gat van één tegel)
route('POST', '/gate', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doPlaceGate(s, int(body.i, -9999), int(body.j, -9999), ctx.now, ctx.world.speed));
});

// de beschadigde stadsmuur sneller laten herstellen (voor grondstoffen; anders herstelt ze vanzelf, traag)
route('POST', '/wall/repair', { auth: true, active: true }, async (ctx) => townAction(ctx, (s) => doRepairWall(s)));
// alle vernielde muurstukken en poorten opnieuw laten metselen
route('POST', '/wall/breach', { auth: true, active: true }, async (ctx) => townAction(ctx, (s) => doFixBreach(s, ctx.now, ctx.world.speed)));

route('POST', '/upgrade', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doUpgrade(s, int(body.id), ctx.now, ctx.world.speed));
});

route('POST', '/train', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const away = await awayInfo(ctx.db, ctx.player.id);
  return townAction(ctx, (s) => doTrain(s, String(body.unit), int(body.count), ctx.now, ctx.world.speed, away.pop, away.nobles));
});

// een training annuleren: key = wachtrij, id = opdracht (oudere opdrachten: i + unit), n = hoeveel (leeg = alles wat nog moet komen)
route('POST', '/train/cancel', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const id = await myTown(ctx);
  const n = body.n === undefined || body.n === null ? null : int(body.n, -1);
  const { town, result } = await mutateTown(ctx.db, ctx.world, id, ctx.now,
    (s) => doCancelTrain(s, String(body.key), int(body.id, 0), int(body.i, -1), String(body.unit || ''), n, ctx.now));
  return json({ ok: true, state: town.state, cancel: result });
});

// troepen en dorpelingen ontslaan (thuis): plaats in de bevolking vrij, een deel van de kosten terug; niet tijdens een slag
// in je stad. units = { soort: aantal }, villagers = { taak: aantal } ('idle' of een werkplek)
route('POST', '/dismiss', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const units = {};
  for (const k of ARMY_UNITS) { const v = int(body.units && body.units[k]); if (v > 0) units[k] = v; }
  const vill = {};
  for (const k of VILL_JOBS) { const v = int(body.villagers && body.villagers[k]); if (v > 0) vill[k] = v; }
  const busy = await ctx.db.prepare("SELECT id FROM battles WHERE def_player = ? AND status IN ('choose', 'live') AND target_kind NOT IN ('practice', 'friendly') LIMIT 1").bind(ctx.player.id).first();
  if (busy) throw new GameError('Je stad wordt aangevallen: ontslaan kan pas na de slag.');
  return townAction(ctx, (s) => doDismiss(s, units, vill));
});

route('POST', '/research', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doResearch(s, String(body.id), ctx.now, ctx.world.speed));
});

route('POST', '/villagers', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  // enkel waar nieuwe dorpelingen heen gaan: de verdeling blijft zoals ze op de server staat
  if (body.rally && !JOBS.some((r) => body[r] !== undefined)) return townAction(ctx, (s) => setRally(s, String(body.rally)));
  const alloc = {};
  for (const r of JOBS) if (body[r] !== undefined || r !== 'fish') alloc[r] = int(body[r], -1);
  return townAction(ctx, (s) => doAssign(s, alloc, body.rally));
});

// een vissersbootje bouwen in het havenhuis
route('POST', '/boat', { auth: true, active: true }, async (ctx) => townAction(ctx, (s) => doBoat(s, ctx.now, ctx.world.speed)));

// een dorpeling een vondst (schaap, boom, rotsen, goud) laten oogsten
route('POST', '/harvest', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const job = typeof body.job === 'string' ? body.job : null;
  return townAction(ctx, (s) => doHarvest(s, int(body.nodeId), job, ctx.now));
});

// grond bijkopen (lot van 4 x 4 tegels)
route('POST', '/land', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doBuyLot(s, int(body.li, NaN), int(body.lj, NaN)));
});

// muren plaatsen of afbreken, tegel per tegel
route('POST', '/walls', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const tiles = Array.isArray(body.tiles) ? body.tiles.slice(0, 80).map((t) => (Array.isArray(t) ? [int(t[0], NaN), int(t[1], NaN)] : null)).filter(Boolean) : [];
  return townAction(ctx, (s) => (body.remove ? doRemoveWalls(s, tiles, ctx.now) : doPlaceWalls(s, tiles, ctx.now, ctx.world.speed)));
});

// eenheden in je eigen gebied besturen (verkennen, aanvallen, verzamelen, bos kappen, naar huis)
const FIELD_AT_WINDOW = 10000;
const FIELD_MAX_OPS = 16;
limitFights(SKIRMISH.work); // rekentijd: een verzoek rekent hooguit zoveel gevecht uit

function fieldOp(s, op, at) {
  const to = op.to && { x: Number(op.to.x), y: Number(op.to.y) };
  const target = op.target && typeof op.target === 'object' ? op.target : null;
  const pace = Number(op.pace) > 0 ? Number(op.pace) : null;
  if (op.action === 'send') {
    const from = op.from && { x: Number(op.from.x), y: Number(op.from.y) };
    return doFieldSend(s, op.spec || {}, from, to, target, at, pace);
  }
  if (op.action === 'split') return doFieldSplit(s, int(op.id), op.units && typeof op.units === 'object' ? op.units : {}, to, target, at, pace, int(op.who));
  if (op.action === 'join') return doFieldJoin(s, int(op.id), int(op.from), at);
  return doFieldOrder(s, int(op.id), to, target, at, pace);
}

// Eén of meer bevelen (een heel leger = één verzoek). De browser voert ze meteen zelf uit en geeft het tijdstip
// mee; de server rekent de stad tot exact dat tijdstip verder en voert ze daar uit, zodat beide hetzelfde pad
// berekenen en niets verspringt. Enkel een tijdstip van de laatste seconden telt, en nooit vóór de laatst bewaarde stand.
// { action: 'sync', at } = een seintje tijdens een gevecht: enkel bijrekenen en bewaren (dat mag van langer geleden zijn).
// Is er te veel gevecht bij te rekenen voor één verzoek (fieldReach: ±10 ms rekentijd), dan doen we een stuk: behind = true en done = zoveel
// bevelen zijn al gebeurd. Het spel stuurt de rest dan meteen opnieuw.
route('POST', '/field', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const ops = (Array.isArray(body.ops) ? body.ops : [body]).filter((o) => o && typeof o === 'object').slice(0, FIELD_MAX_OPS);
  if (!ops.length) throw new GameError('Geen opdracht.');
  const when = (op) => Math.min(ctx.now, Math.max(op.action === 'sync' ? 0 : ctx.now - FIELD_AT_WINDOW, Math.floor(Number(op.at)) || ctx.now));
  const id = await myTown(ctx);
  const { town, result } = await mutateTown(ctx.db, ctx.world, id, 0, (s) => {
    const errors = []; let left = SKIRMISH.work; let done = 0;
    for (const op of ops) {
      const at = Math.max(when(op), s.t);
      const r = fieldReach(s, at, left);
      left -= r.work;
      advance(s, r.t, ctx.world.speed);
      if (r.t < at) return { errors, done, behind: true };
      done++;
      if (op.action === 'sync') continue;
      try { fieldOp(s, op, at); } catch (e) {
        if (!(e instanceof GameError)) throw e;
        errors.push(e.message);
      }
    }
    if (errors.length === ops.length) throw new GameError(errors[0]);
    return { errors, done, behind: false };
  });
  return json({ ok: true, state: town.state, ...result });
});

route('POST', '/trade', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return townAction(ctx, (s) => doTrade(s, String(body.give), String(body.get), int(body.amount), ctx.now));
});

// ---------- legers ----------

// zelf besturen of automatisch, al gekozen bij het vertrek (of null: de vraag komt 5 minuten voor de aankomst)
const modeOf = (v) => (v === 'manual' || v === 'auto' ? v : null);

// avondklok: 's nachts vallen echte spelers elkaar niet aan (human = verdedigt er een echte speler?)
function checkCurfew(now, human) {
  if (!curfewFor(now, human)) return;
  throw new GameError(`Het is avondklok: tussen ${hourText(CURFEW.from)} en ${hourText(CURFEW.to)} kunnen spelers elkaar niet aanvallen. Vanaf ${hourText(CURFEW.to)} kan het weer. Roverskampen kan je altijd aanvallen.`);
}

// Wie vertrekt er? Op verkenning gaan enkel verkenners, met elk ander leger (aanval, versterking) nooit verkenners of spionnenvangers.
function marchUnits(units, body, kind) {
  for (const k of ARMY_UNITS) { const v = int(body.units && body.units[k]); if (v > 0) units[k] = v; }
  if (!countUnits(units)) throw new GameError('Kies troepen.');
  if (kind === 'scout' && Object.keys(units).some((k) => k !== 'scout')) throw new GameError('Op verkenning stuur je enkel verkenners.');
  if (units.catcher) throw new GameError('Spionnenvangers blijven altijd thuis.');
  if (kind !== 'scout' && units.scout) throw new GameError('Verkenners gaan niet mee met een leger. Stuur ze op verkenning.');
}

route('POST', '/march', { auth: true, active: true }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  const kind = String(body.kind);
  if (!['attack', 'scout', 'support', 'trade'].includes(kind)) throw new GameError('Ongeldige opdracht.');
  const home = await db.prepare('SELECT id, x, y, state FROM towns WHERE player_id = ?').bind(player.id).first();
  const homeState = JSON.parse(home.state);
  const homeTech = homeState.tech || null;
  const road = buffMult(homeState.buffs, 'roads'); // Snelle wegen (clanuitdagingen)

  let target;
  let targetTeam = 0;
  const tkind = body.targetKind === 'camp' ? 'camp' : body.targetKind === 'hill' ? 'hill' : 'town';
  if (body.targetKind === 'quest') return json(await marchToQuest(ctx, body, kind));
  if (body.targetKind === 'xmas') return json(await marchToXmas(ctx, body, kind));
  if (tkind === 'hill') return marchToHill(ctx, body, kind, home, homeTech, road);
  if (tkind === 'camp') {
    if (kind !== 'attack' && kind !== 'scout') throw new GameError('Rovers kan je enkel aanvallen of verkennen.');
    target = await db.prepare('SELECT id, x, y, state FROM camps WHERE id = ?').bind(int(body.targetId)).first();
    if (!target || JSON.parse(target.state).dead) throw new GameError('Dit roverskamp is er niet meer: iemand versloeg het al. Kijk op de kaart waar nieuwe rovers opdoken.');
  } else {
    target = await db.prepare('SELECT t.id, t.x, t.y, t.player_id, p.team_id, p.created_at, p.peace_until, p.bot, p.name AS pname FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?')
      .bind(int(body.targetId)).first();
    if (target) targetTeam = target.team_id;
  }
  if (!target) throw new GameError('Doelwit niet gevonden.');
  if (tkind === 'town' && target.id === home.id) throw new GameError('Dat is je eigen stad.');
  if (kind === 'attack') checkCurfew(now, tkind === 'town' && !target.bot);
  // heer en vazal vallen elkaar niet aan, maar mogen elkaar wel helpen; een vazal valt ook de clan van zijn heer niet aan
  const { rel, lordTeam } = tkind === 'town' ? await vassalTies(db, player.id, target.player_id) : { rel: null, lordTeam: 0 };
  const sameClan = tkind === 'town' && targetTeam === player.team_id;
  const ally = sameClan || !!rel;
  const hostile = kind === 'attack' || kind === 'scout';
  if (hostile && rel) throw new GameError(rel === 'lord' ? 'Dit is je vazal: die val je niet aan.' : 'Je kan je heer niet aanvallen. Enkel een clanlid kan je bevrijden, door je heer te verslaan.');
  if (hostile && lordTeam && targetTeam === lordTeam) throw new GameError('Je bent vazal: je kan geen clanlid van je heer aanvallen. Enkel een clanlid van jou kan je bevrijden, door je heer te verslaan.');
  // een clanlid aanvallen of verkennen mag: dat is verraad (de browser vraagt eerst of je het zeker weet)
  const betray = hostile && sameClan;
  if (betray && seasonRules(world).clans) throw new GameError(`Je valt je eigen clan niet aan. ${FIXED_CLANS}`);
  if (betray && body.betray !== true) throw new GameError('Dit is je bondgenoot. Bevestig dat je hem wil verraden.');
  if ((kind === 'support' || kind === 'trade') && !ally) throw new GameError('Dat kan enkel bij bondgenoten.');

  const units = {};
  const res = {};
  if (kind === 'trade') {
    for (const r of RES) { const v = int(body.res && body.res[r]); if (v > 0) res[r] = v; }
    if (!Object.keys(res).length) throw new GameError('Kies grondstoffen om te sturen.');
  } else {
    marchUnits(units, body, kind);
  }
  if (units.noble && kind !== 'attack' && kind !== 'support') throw new GameError('Een edelman gaat enkel mee met een aanval of als versterking.');
  // één edelman per aanval: de trouw nog eens verlagen kan enkel met een nieuwe aanval (applyNobles telt er ook maar één)
  if (kind === 'attack' && units.noble > LOYALTY.perAttack) {
    throw new GameError('Stuur maar één edelman per aanval: elke aanval verlaagt de trouw één keer. Wil je de trouw verder verlagen, stuur dan een aparte aanval met je volgende edelman.');
  }
  const speed = (kind === 'trade' ? MARKET.merchantSpeed : slowestSpeed(units, homeTech)) * road;
  const dur = travelMs(world, home, target, speed);
  if ((kind === 'attack' || kind === 'scout') && tkind === 'town') {
    const why = peaceBlock(world, player, target, now, now + dur);
    if (why) throw new GameError(why);
  }

  // de troepen (of de lading) verlaten de stad en de mars vertrekt in één opdracht (atomic.js)
  const { rows: [ins] } = await mutateTown(db, world, home.id, now, (s) => {
    if (kind === 'trade') {
      const L = bLevel(s, 'market');
      if (!L) throw new GameError('Je hebt een markt nodig om karavanen te sturen.');
      const total = Object.values(res).reduce((a, b) => a + b, 0);
      const cap = shipMax(L, s.tech, s.buffs);
      if (total > cap) throw new GameError(`Je markt kan maximaal ${cap} per karavaan sturen.`);
      for (const r of Object.keys(res)) if (s.res[r] < res[r]) throw new GameError('Niet genoeg grondstoffen.');
      // naar eenzelfde speler hooguit één karavaan per 8 uur
      const wait = tradeWait(s, target.player_id, now);
      if (wait > 0) throw new GameError(`Je stuurde ${target.pname || 'deze speler'} al een karavaan. Naar dezelfde speler kan maar één karavaan per ${MARKET.tradeGapMs / 3600000} uur: de volgende kan over ${fmtDuration(wait)}.`);
      for (const r of Object.keys(res)) s.res[r] -= res[r];
      noteTrade(s, target.player_id, now);
    } else {
      for (const k of Object.keys(units)) if ((s.units[k] || 0) < units[k]) throw new GameError(`Niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
      for (const k of Object.keys(units)) {
        s.units[k] -= units[k];
        if (!s.units[k]) delete s.units[k];
      }
    }
  }, () => ({
    after: [marchRow({ player: player.id, team: player.team_id, kind, from: home, tkind, tteam: targetTeam, to: target, units, res, at: now, arrive: now + dur, mode: kind === 'attack' ? modeOf(body.mode) : null })],
  }));
  // verraad: de clan kan je de komende dagen buitenzetten
  if (betray && kind === 'attack') await db.prepare('UPDATE players SET traitor_at = ? WHERE id = ?').bind(now, player.id).run();
  // de verdediger krijgt meteen een melding op zijn gsm (als hij die aan heeft)
  if (kind === 'attack' && tkind === 'town' && ins.meta && ins.meta.last_row_id) ctx.later((d) => notifyAttack(d, ins.meta.last_row_id, now));
  return json({ ok: true, arriveAt: now + dur, betray });
});

// Een leger naar de heuvelstad: aanvallen (in de wachtrij: hooguit één aanval per 15 minuten, per speler hooguit
// HILL.maxAttacks tegelijk onderweg), verkennen of versterken
// (enkel als je clan de stad houdt, of als ze leeg staat). Een vazal doet niet mee.
async function marchToHill(ctx, body, kind, home, homeTech, road) {
  const { db, world, player, now } = ctx;
  if (kind === 'trade') throw new GameError('Naar de heuvelstad stuur je geen grondstoffen.');
  const h = await activeHill(db);
  if (!h || h.id !== int(body.targetId)) throw new GameError('Deze heuvelstad is er niet (meer).');
  if (kind !== 'scout' && await isVassal(db, player.id)) throw new GameError('Je bent vazal: je kan de heuvelstad niet aanvallen of versterken.');
  const mine = !h.bot && h.holder_team === player.team_id;
  const empty = !h.bot && !h.holder_team;
  if (kind === 'attack' && mine) throw new GameError('Je clan houdt de heuvelstad al: stuur versterking.');
  // avondklok: enkel als er spelers in zitten (de Wachters, een lege stad en computerspelers mag je altijd aanvallen)
  if (kind === 'attack' && !h.bot && !empty) checkCurfew(now, !((await db.prepare('SELECT bot FROM players WHERE id = ?').bind(h.holder_player).first()) || {}).bot);
  if (kind === 'support' && !mine && !empty) throw new GameError('Versterking kan enkel als je clan de heuvelstad houdt (of als ze leeg staat).');
  if (kind === 'attack' && now < peaceEnd(world, player)) throw new GameError('Je hebt nog vrede: tot dan kan je de heuvelstad niet aanvallen.');
  // hooguit HILL.maxAttacks aanvallen tegelijk onderweg (insertHillAttack controleert het nog eens, atomair)
  if (kind === 'attack') { const full = await hillAttackLimit(db, h, player.id, now); if (full) throw new GameError(full, 409); }
  const units = {};
  marchUnits(units, body, kind);
  if (units.noble) throw new GameError('Edelmannen kunnen niets doen in de heuvelstad.');
  const dur = travelMs(world, home, h, slowestSpeed(units, homeTech) * road);
  const leave = (s) => {
    for (const k of Object.keys(units)) if ((s.units[k] || 0) < units[k]) throw new GameError(`Niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
    for (const k of Object.keys(units)) { s.units[k] -= units[k]; if (!s.units[k]) delete s.units[k]; }
  };
  let arriveAt = now + dur;
  if (kind === 'attack') {
    const r = await insertHillAttack(db, h, { player: player.id, team: player.team_id, town: home.id, x: home.x, y: home.y, units, now, mode: modeOf(body.mode) }, now + dur, async (also) => {
      try { return (await mutateTown(db, world, home.id, now, leave, () => also)).rows[0]; } catch (e) { if (e instanceof GoneError) return null; throw e; }
    });
    arriveAt = r.arriveAt;
  } else {
    await mutateTown(db, world, home.id, now, leave, () => ({ after: [marchRow({ player: player.id, team: player.team_id, kind, from: home, tkind: 'hill', tteam: h.holder_team || 0, to: h, units, at: now, arrive: arriveAt })] }));
  }
  return json({ ok: true, arriveAt, queued: arriveAt > now + dur + 1000 });
}

// open veldslag: een aanval op je stad onderweg tegemoet gaan (troepen van thuis; geen edelman).
// Een verkenning niet: die ziet niemand aankomen.
route('POST', '/intercept', { auth: true, active: true }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  const home = await db.prepare('SELECT id, x, y, state FROM towns WHERE player_id = ?').bind(player.id).first();
  const m = await db.prepare("SELECT * FROM marches WHERE id = ? AND kind = 'attack' AND status = 'out' AND target_kind = 'town' AND target_id = ?")
    .bind(int(body.march), home.id).first();
  if (!m) throw new GameError('Dit leger valt jouw stad niet (meer) aan.');
  // een leger ga je maar één keer tegemoet: wie het onderweg al ontmoette en verloor, kan het niet opnieuw
  if (m.fought) throw new GameError('Je ging dit leger al tegemoet: een tweede keer kan niet.');
  const busy = await db.prepare("SELECT id FROM marches WHERE kind = 'intercept' AND target_kind = 'march' AND target_id = ? AND status IN ('out', 'battle')").bind(m.id).first();
  if (busy) throw new GameError('Je stuurde al troepen naar dit leger.');
  const units = {};
  for (const k of MARCH_UNITS) {
    if (k === 'noble') continue;
    const v = int(body.units && body.units[k]); if (v > 0) units[k] = v;
  }
  if (!countUnits(units)) throw new GameError('Kies troepen.');
  const { tech = null, buffs } = JSON.parse(home.state);
  const plan = interceptPlan({ fx: m.from_x, fy: m.from_y, tx: m.to_x, ty: m.to_y, dep: m.depart_at, arr: m.arrive_at }, home, slowestSpeed(units, tech) * buffMult(buffs, 'roads'), now, world.speed);
  if (plan.left < INTERCEPT.minMs) throw new GameError('Te laat: dit leger staat al bijna aan je poort.');
  await mutateTown(db, world, home.id, now, (s) => {
    for (const k of Object.keys(units)) if ((s.units[k] || 0) < units[k]) throw new GameError(`Niet genoeg ${UNITS[k].name.toLowerCase()}s thuis.`);
    for (const k of Object.keys(units)) { s.units[k] -= units[k]; if (!s.units[k]) delete s.units[k]; }
  }, () => ({
    after: [marchRow({ player: player.id, team: player.team_id, kind: 'intercept', from: home, tkind: 'march', tteam: m.team_id, to: { id: m.id, x: plan.x, y: plan.y }, units, at: now, arrive: plan.at, mode: modeOf(body.mode) })],
  }));
  return json({ ok: true, meetAt: plan.at });
});

// troepen onderweg terugroepen (ook na een open veldslag, in plaats van door te stoten naar de stad)
route('POST', '/march/turnback', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return json({ ok: true, ...(await turnBack(ctx.db, ctx.world, ctx.player.id, int(body.id), ctx.now)) });
});

// troepen bij een bondgenoot terugroepen (door de eigenaar) of terugsturen (door de gastheer).
// body.units (soort -> aantal) = enkel die troepen; zonder units: alles. De rest blijft en verdedigt mee.
route('POST', '/recall', { auth: true, active: true }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  const sp = await db.prepare(
    'SELECT s.*, h.x AS hx, h.y AS hy, h.player_id AS host_owner, f.x AS fx, f.y AS fy, json_extract(f.state, \'$.buffs.roads\') AS road, json_extract(f.state, \'$.tech.horseshoes\') AS shoes, p.team_id FROM support s JOIN towns h ON h.id = s.host_town JOIN towns f ON f.id = s.from_town JOIN players p ON p.id = s.player_id WHERE s.id = ?',
  ).bind(int(body.id)).first();
  if (!sp || (sp.player_id !== player.id && sp.host_owner !== player.id)) throw new GameError('Niet gevonden.');
  const want = body.units && typeof body.units === 'object' && !Array.isArray(body.units) ? body.units : null;
  // (met de hoefijzers en Snelle wegen van de eigenaar, zoals op de heenweg)
  let dur = 0;
  const r = await takeSupport(db, sp.id, want, (took) => {
    dur = travelMs(world, { x: sp.hx, y: sp.hy }, { x: sp.fx, y: sp.fy }, slowestSpeed(took, { horseshoes: sp.shoes }) * buffMult({ roads: sp.road }, 'roads'));
    return marchRow({ player: sp.player_id, team: sp.team_id, kind: 'return', from: { id: sp.from_town, x: sp.fx, y: sp.fy }, tteam: sp.team_id, to: { id: sp.host_town, x: sp.hx, y: sp.hy }, units: took, at: now, arrive: now + dur, status: 'back' });
  });
  if (!r) throw new GameError('Niet gevonden.');
  return json({ ok: true, units: r.took, left: r.left, arriveAt: now + dur });
});

// ---------- Koning van de Heuvel ----------

// eigen troepen uit de heuvelstad terughalen
// body.units (soort -> aantal) = enkel die troepen; zonder units: alles
route('POST', '/hill/recall', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const want = body.units && typeof body.units === 'object' && !Array.isArray(body.units) ? body.units : null;
  return json(await recallHill(ctx.db, ctx.world, ctx.player.id, ctx.now, want));
});

// een relikwie (uit je monument) verplaatsen naar een clanlid met een monument: vertrekt na 2 uur (nieuw seizoen: 4 uur, seasonRules), iedereen krijgt een melding
route('POST', '/relic/move', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return json({ ok: true, ...(await moveRelic(ctx.db, ctx.world, ctx.player, int(body.to), ctx.now)) });
});

route('POST', '/relic/cancel', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return json(await cancelRelic(ctx.db, ctx.world, ctx.player, int(body.id), ctx.now));
});

// de koning zonder eigen monument kiest het clanlid dat de relikwie krijgt
route('POST', '/relic/choose', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return json({ ok: true, ...(await chooseRelic(ctx.db, ctx.world, ctx.player, int(body.id), int(body.to), ctx.now)) });
});

// ---------- clanuitdagingen (quest.js) ----------

// de bevelhebber van je clan voor de Slag om de Vallei (de clan krijgt het ook als chatmelding op de gsm)
route('POST', '/quest/commander', { auth: true, active: true }, async (ctx) => {
  const { db, player, now, later } = ctx;
  const out = await chooseCommander(ctx, await readJson(ctx.request));
  if (!out.same) { await markChat(db, { chan: 'team', from: player.id, team: player.team_id, now }); later((d) => notifyChats(d, now)); }
  return json(out);
});
// eigen troepen terughalen van het veld (units = enkel die troepen)
route('POST', '/quest/recall', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  return json(await recallQuest(ctx, body.units && typeof body.units === 'object' && !Array.isArray(body.units) ? body.units : null));
});

// ---------- meldingen op je gsm ----------

route('GET', '/push/key', { auth: true, process: false }, async ({ db }) => json({ key: (await vapidKeys(db)).pub }));

route('POST', '/push/subscribe', { auth: true, process: false }, async (ctx) => {
  const { db, player, now } = ctx;
  const body = await readJson(ctx.request);
  const ep = String(body.endpoint || '');
  const keys = body.keys || {};
  const ok = (v, a, b) => typeof v === 'string' && /^[A-Za-z0-9_-]+$/.test(v) && v.length >= a && v.length <= b;
  if (!validPushEndpoint(ep) || ep.length > 900 || !ok(keys.p256dh, 80, 100) || !ok(keys.auth, 16, 30)) throw new GameError('Ongeldige inschrijving voor meldingen.');
  await db.prepare(
    `INSERT INTO push_subs (player_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET player_id = excluded.player_id, p256dh = excluded.p256dh, auth = excluded.auth`,
  ).bind(player.id, ep, keys.p256dh, keys.auth, now).run();
  // hooguit 4 toestellen per speler
  await db.prepare('DELETE FROM push_subs WHERE player_id = ? AND id NOT IN (SELECT id FROM push_subs WHERE player_id = ? ORDER BY id DESC LIMIT 4)')
    .bind(player.id, player.id).run();
  return json({ ok: true, prefs: await pushPrefs(db, player.id, ep) });
});

// welke meldingen staan aan op dit toestel (per inschrijving)
async function pushPrefs(db, playerId, endpoint) {
  const r = await db.prepare('SELECT n_now, n_ally, n_attack, n_build, n_march, n_chat, n_relic FROM push_subs WHERE endpoint = ? AND player_id = ?').bind(endpoint, playerId).first();
  return r ? { now: !!r.n_now, ally: !!r.n_ally, attack: !!r.n_attack, build: !!r.n_build, march: !!r.n_march, chat: !!r.n_chat, relic: !!r.n_relic } : null;
}

// meldingen apart aan/uit zetten op dit toestel
route('POST', '/push/prefs', { auth: true, process: false }, async (ctx) => {
  const { db, player } = ctx;
  const body = await readJson(ctx.request);
  const ep = String(body.endpoint || '');
  const cur = await pushPrefs(db, player.id, ep);
  if (!cur) throw new GameError('Meldingen staan niet aan op dit toestel.');
  const v = (k) => (typeof body[k] === 'boolean' ? body[k] : cur[k]) ? 1 : 0;
  // chat uit: wat nog klaarstond, gaat ook niet meer uit
  await db.prepare('UPDATE push_subs SET n_now = ?, n_ally = ?, n_attack = ?, n_build = ?, n_march = ?, n_chat = ?, n_relic = ?, chat_at = CASE WHEN ? = 1 THEN chat_at END, chat_ch = CASE WHEN ? = 1 THEN chat_ch ELSE 0 END, relic_at = CASE WHEN ? = 1 THEN relic_at END WHERE endpoint = ? AND player_id = ?')
    .bind(v('now'), v('ally'), v('attack'), v('build'), v('march'), v('chat'), v('relic'), v('chat'), v('chat'), v('relic'), ep, player.id).run();
  return json({ ok: true, prefs: await pushPrefs(db, player.id, ep) });
});

route('POST', '/push/unsubscribe', { auth: true, process: false }, async (ctx) => {
  const body = await readJson(ctx.request);
  await ctx.db.prepare('DELETE FROM push_subs WHERE endpoint = ? AND player_id = ?').bind(String(body.endpoint || ''), ctx.player.id).run();
  return json({ ok: true });
});

// proefmelding naar je eigen toestellen
route('POST', '/push/test', { auth: true, process: false }, async ({ db, player }) => {
  const sent = await notifyPlayer(db, await vapidKeys(db), player.id, {
    title: 'Meldingen staan aan', body: 'Je krijgt een melding bij een aanval op je stad of op een clanlid, als een bouwer vrij is, als je leger bijna aankomt en bij een nieuw chatbericht. Kies in het spel welke.', tag: 'test', url: '/',
  }, 300);
  return json({ ok: true, sent });
});

// Vooraf kiezen voor een slag die er nog aankomt: zelf besturen of automatisch (setMarchMode in command.js).
route('POST', '/march/mode', { auth: true, active: true }, async (ctx) => {
  const body = await readJson(ctx.request);
  const mode = modeOf(body.mode);
  if (!await setMarchMode(ctx.db, ctx.player.id, int(body.id), mode)) throw new GameError('Dit leger is al aangekomen.');
  return json({ ok: true, mode });
});

// Dezelfde keuze met een knop in de melding op je gsm (sw.js), ook als het spel dicht is: daar is geen aangemelde sessie, wel een sleutel
// die enkel in de (versleutelde) melding staat en enkel deze ene keuze toelaat (choiceKey in push.js).
route('POST', '/march/choose', { active: true, process: false }, async (ctx) => {
  const body = await readJson(ctx.request);
  const id = int(body.id); const p = int(body.p); const mode = modeOf(body.mode);
  if (!mode || !safeEqual(String(body.key || ''), await choiceKey(await vapidKeys(ctx.db), id, p))) throw new GameError('Deze keuze is niet geldig.', 403);
  if (!await setMarchMode(ctx.db, p, id, mode)) throw new GameError('Dit leger is al aangekomen.');
  return json({ ok: true, mode });
});

// ---------- veldslagen (zelf besturen of automatisch) ----------

route('GET', '/battle', { auth: true, process: false }, async ({ db, world, player, now, url }) => {
  const have = url.searchParams.get('have');
  return json({ now, battle: await battleView(db, world, int(url.searchParams.get('id')), player, now, have ? Number(have) : null) });
});

route('POST', '/battle/mode', { auth: true, process: false }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  return json({ now, battle: await setBattleMode(db, world, int(body.id), player.id, String(body.mode || ''), now, body.have != null ? Number(body.have) : null) });
});

// oefenslag: meteen een slag van 30 tegen 30 tegen de computer (zonder gevolgen)
route('POST', '/battle/practice', { auth: true, process: false }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  return json({ now, battle: await startPractice(db, world, player, String(body.role || ''), now) });
});

// vriendschappelijke slag: een clanlid uitdagen met je huidige leger (role = jouw kant: 'att' of 'def'), zonder gevolgen
route('POST', '/friendly/challenge', { auth: true, process: false, active: true }, async (ctx) => {
  const { db, world, player, now, later } = ctx;
  const body = await readJson(ctx.request);
  const r = await challengeFriendly(db, world, player, int(body.to), String(body.role || ''), now);
  later((d) => notifyChallenge(d, r.battle.id, now)); // melding op de gsm van je clanlid
  return json({ now, battle: r.battle, msg: r.msg });
});

// antwoord op een uitdaging: aanvaarden (mode 'manual' = zelf besturen, 'auto' = de computer), weigeren of intrekken
route('POST', '/friendly/answer', { auth: true, process: false, active: true }, async (ctx) => {
  const { db, world, player, now, later } = ctx;
  const body = await readJson(ctx.request);
  const r = await answerFriendly(db, world, player, int(body.id), !!body.accept, String(body.mode || ''), now);
  if (r.battle.status === 'choose' || r.battle.status === 'live') later((d) => notifyAccepted(d, r.battle.id, now)); // de slag wacht op de uitdager
  return json({ now, battle: r.battle, msg: r.msg || null });
});

// vriendschappelijke slag die nog op je clanlid wacht: niet langer wachten, de computer leidt zijn troepen
route('POST', '/friendly/nowait', { auth: true, process: false }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  return json({ now, battle: await skipWait(db, world, player, int(body.id), now) });
});

// overval van de barbaren: de slag zelf spelen (binnen de 15 minuten dat ze naar je dorp trekken)
route('POST', '/raid/defend', { auth: true, process: false }, async (ctx) => {
  const { db, world, player, now } = ctx;
  return json({ now, battle: await startRaid(db, world, player, now) });
});

route('POST', '/battle/order', { auth: true, process: false }, async (ctx) => {
  const { db, world, player, now } = ctx;
  const body = await readJson(ctx.request);
  return json({ now, battle: await battleOrder(db, world, int(body.id), player.id, body, now) });
});

// replay van een automatisch uitgerekende slag: het recept, de browser speelt de slag zelf na (24 uur te bekijken)
// (share = een bericht in de clanchat met een gedeeld rapport: dan mag ook een clanlid de replay van dat rapport bekijken)
route('GET', '/replay', { auth: true, process: false }, async ({ db, player, now, url }) => {
  const id = int(url.searchParams.get('id'));
  const share = int(url.searchParams.get('share'));
  const via = share ? await sharedReplay(db, share, id, player) : null;
  return json({ now, replay: await loadReplay(db, id, player.id, now, via) });
});

// ---------- rapporten en chat ----------

route('GET', '/reports', { auth: true, process: false }, async ({ db, player }) => {
  const rows = (await db.prepare(
    'SELECT id, created_at, kind, title, seen FROM reports WHERE player_id = ? ORDER BY id DESC LIMIT 60',
  ).bind(player.id).all()).results;
  return json({ reports: rows });
});

route('GET', '/report', { auth: true, process: false }, async ({ db, player, url }) => {
  const id = int(url.searchParams.get('id'));
  const row = await db.prepare('SELECT * FROM reports WHERE id = ? AND player_id = ?').bind(id, player.id).first();
  if (!row) throw new GameError('Rapport niet gevonden.', 404);
  if (!row.seen) await db.prepare('UPDATE reports SET seen = 1 WHERE id = ?').bind(id).run();
  return json({ report: { ...row, data: JSON.parse(row.data) } });
});

route('POST', '/reports/read-all', { auth: true, process: false }, async ({ db, player }) => {
  await db.prepare('UPDATE reports SET seen = 1 WHERE player_id = ? AND seen = 0').bind(player.id).run();
  return json({ ok: true });
});

// ---------- rapporten delen met je clan ----------
// Een kopie van het rapport hangt aan een bericht in de clanchat (messages.report); clanleden openen het via /chat/report.

// goed of slecht nieuws, vanuit wie het rapport kreeg (voor het kaartje in de chat)
export function reportResult(kind, d) {
  if (!d) return null;
  if (d.type === 'battle' || d.type === 'field') return (kind === 'attack') === !!d.attWins ? 'win' : 'lose';
  if (d.type === 'scout') return d.success ? 'win' : 'lose';
  if (d.type === 'scouted') return d.success ? 'lose' : 'win';
  if (d.type === 'scoutfield') return d.side === 'att' ? 'lose' : 'win';
  return null;
}

route('POST', '/report/share', { auth: true, process: false }, async ({ db, player, request, now, later }) => {
  const body = await readJson(request);
  const id = int(body.id);
  const note = String(body.note || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const row = await db.prepare('SELECT id, created_at, kind, title, data, shared FROM reports WHERE id = ? AND player_id = ?').bind(id, player.id).first();
  if (!row) throw new GameError('Rapport niet gevonden.', 404);
  if (row.shared === player.team_id) throw new GameError('Je deelde dit rapport al met je clan.');
  const data = JSON.parse(row.data);
  const rep = JSON.stringify({ rid: row.id, kind: row.kind, title: row.title, res: reportResult(row.kind, data), at: row.created_at, note, data });
  if (rep.length > 60000) throw new GameError('Dit rapport is te groot om te delen.');
  // eerst opeisen (zo komt het nooit twee keer in de chat, ook niet bij twee snelle tikken), dan het bericht
  const upd = await db.prepare('UPDATE reports SET shared = ? WHERE id = ? AND player_id = ? AND (shared IS NULL OR shared != ?)')
    .bind(player.team_id, row.id, player.id, player.team_id).run();
  if (!upd.meta.changes) throw new GameError('Je deelde dit rapport al met je clan.');
  const msg = await postChat(db, player, `team:${player.team_id}`, `Rapport: ${row.title}${note ? ` · ${note}` : ''}`.slice(0, 300), now, later, rep);
  return json({ ok: true, shared: player.team_id, msg });
});

// een gedeeld rapport openen: enkel voor wie nu in de clan zit waar het gedeeld werd
async function sharedRow(db, msgId, player) {
  const row = await db.prepare('SELECT id, channel, player_id, name, created_at, report FROM messages WHERE id = ?').bind(msgId).first();
  if (!row || !row.report || row.channel !== `team:${player.team_id}`) throw new GameError('Dit gedeelde rapport is niet (meer) te zien.', 404);
  return { ...row, rep: JSON.parse(row.report) };
}

route('GET', '/chat/report', { auth: true, process: false }, async ({ db, player, url }) => {
  const row = await sharedRow(db, int(url.searchParams.get('id')), player);
  const r = row.rep;
  return json({
    report: {
      id: r.rid, kind: r.kind, title: r.title, created_at: r.at, data: r.data, note: r.note || '',
      msg: row.id, by: row.name, byId: row.player_id, mine: row.player_id === player.id, sharedAt: row.created_at,
    },
  });
});

// replay van een gedeeld rapport: enkel de replay die in dat rapport staat, bekeken zoals wie deelde ze zag
async function sharedReplay(db, msgId, replayId, player) {
  const row = await sharedRow(db, msgId, player);
  if (!row.rep.data || row.rep.data.replay !== replayId) throw new GameError('Deze replay bestaat niet (meer).', 404);
  return { role: row.rep.kind === 'attack' ? 'att' : 'def', by: row.name };
}

// ---------- chat ----------

function channelFor(player, ch) {
  return ch === 'team' ? `team:${player.team_id}` : 'world';
}

// een bericht in de chat (met eventueel een gedeeld rapport): oude berichten af en toe opruimen, meldingen klaarzetten
async function postChat(db, player, ch, text, now, later, report = null) {
  const ins = await db.prepare('INSERT INTO messages (channel, player_id, name, text, created_at, report) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(ch, player.id, player.name, text, now, report).run();
  if (ins.meta.last_row_id % 25 === 0) {
    await db.prepare('DELETE FROM messages WHERE channel = ? AND id < ?').bind(ch, ins.meta.last_row_id - 300).run();
  }
  // meldingen op de gsm van de clan (of van iedereen): eerst markeren, dan meteen een eerste portie versturen
  await markChat(db, { chan: ch === 'world' ? 'world' : 'team', from: player.id, team: player.team_id, now });
  later((d) => notifyChats(d, now));
  return ins.meta.last_row_id;
}

// een gedeeld rapport komt mee als klein kaartje (rep); de inhoud zelf haalt de browser pas bij het openen
route('GET', '/chat', { auth: true, process: false }, async ({ db, player, url }) => {
  const ch = channelFor(player, url.searchParams.get('channel'));
  const after = int(url.searchParams.get('after'));
  const rows = (await db.prepare(
    `SELECT id, player_id, name, text, created_at, CASE WHEN report IS NULL THEN NULL ELSE json_object(
       'kind', json_extract(report, '$.kind'), 'title', json_extract(report, '$.title'), 'res', json_extract(report, '$.res'),
       'at', json_extract(report, '$.at'), 'note', json_extract(report, '$.note')) END AS rep
     FROM messages WHERE channel = ? AND id > ? ORDER BY id DESC LIMIT 60`,
  ).bind(ch, after).all()).results.reverse();
  for (const m of rows) { if (m.rep) m.rep = JSON.parse(m.rep); else delete m.rep; }
  return json({ messages: rows });
});

route('POST', '/chat', { auth: true, process: false }, async ({ db, player, request, now, later }) => {
  const body = await readJson(request);
  const text = String(body.text || '').trim().slice(0, 300);
  if (!text) throw new GameError('Leeg bericht.');
  await postChat(db, player, channelFor(player, body.channel), text, now, later);
  return json({ ok: true });
});

// ---------- privéberichten (om te onderhandelen, ook met spelers van een andere clan) ----------

const pairOf = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);

// gesprekken (laatste bericht per speler, ongelezen) en alle echte spelers om een nieuw gesprek mee te beginnen
route('GET', '/dm/list', { auth: true, process: false }, async ({ db, player }) => {
  const last = (await db.prepare(
    `SELECT d.id, d.from_id, d.to_id, substr(d.text, 1, 90) AS text, d.created_at FROM dms d
     JOIN (SELECT MAX(id) AS mid FROM dms WHERE from_id = ? OR to_id = ? GROUP BY pair) x ON x.mid = d.id ORDER BY d.id DESC LIMIT 40`,
  ).bind(player.id, player.id).all()).results;
  const unread = new Map((await db.prepare('SELECT from_id, COUNT(*) AS c FROM dms WHERE to_id = ? AND seen = 0 GROUP BY from_id').bind(player.id).all()).results.map((r) => [r.from_id, r.c]));
  const players = (await db.prepare(
    'SELECT p.id, p.name, p.team_id, p.last_seen, t.name AS team, t.color FROM players p LEFT JOIN teams t ON t.id = p.team_id WHERE p.bot = 0 AND p.id != ? ORDER BY p.name COLLATE NOCASE',
  ).bind(player.id).all()).results.map((r) => ({ id: r.id, name: r.name, teamId: r.team_id, team: r.team, color: r.color, ally: r.team_id === player.team_id }));
  const byId = new Map(players.map((p) => [p.id, p]));
  const convs = last.map((m) => {
    const other = m.from_id === player.id ? m.to_id : m.from_id;
    const p = byId.get(other);
    return { with: other, name: p ? p.name : '?', team: p ? p.team : null, color: p ? p.color : null, ally: !!(p && p.ally), text: m.text, me: m.from_id === player.id, at: m.created_at, unread: unread.get(other) || 0 };
  });
  return json({ convs, players });
});

// één gesprek; wat aan mij gericht was, is nu gelezen
route('GET', '/dm', { auth: true, process: false }, async ({ db, player, url }) => {
  const other = int(url.searchParams.get('with'));
  const p = await db.prepare('SELECT p.id, p.name, p.team_id, t.name AS team, t.color FROM players p LEFT JOIN teams t ON t.id = p.team_id WHERE p.id = ?').bind(other).first();
  if (!p || p.id === player.id) throw new GameError('Speler niet gevonden.', 404);
  const pair = pairOf(player.id, p.id);
  const after = Math.max(0, int(url.searchParams.get('after')));
  const rows = (await db.prepare('SELECT id, from_id, name, text, created_at FROM dms WHERE pair = ? AND id > ? ORDER BY id DESC LIMIT 60').bind(pair, after).all()).results.reverse();
  const upd = await db.prepare('UPDATE dms SET seen = 1 WHERE pair = ? AND to_id = ? AND seen = 0').bind(pair, player.id).run();
  const left = upd.meta.changes ? (await db.prepare('SELECT COUNT(*) AS c FROM (SELECT 1 FROM dms WHERE to_id = ? AND seen = 0 LIMIT 9)').bind(player.id).first()).c : null;
  return json({
    with: { id: p.id, name: p.name, team: p.team, color: p.color, ally: p.team_id === player.team_id },
    messages: rows.map((m) => ({ id: m.id, player_id: m.from_id, name: m.name, text: m.text, created_at: m.created_at, me: m.from_id === player.id })),
    unreadLeft: left,
  });
});

route('POST', '/dm', { auth: true, process: false }, async ({ db, player, request, now, later }) => {
  const body = await readJson(request);
  const text = String(body.text || '').trim().slice(0, 300);
  if (!text) throw new GameError('Leeg bericht.');
  const to = await db.prepare('SELECT id, bot FROM players WHERE id = ?').bind(int(body.to)).first();
  if (!to || to.id === player.id) throw new GameError('Speler niet gevonden.', 404);
  if (to.bot) throw new GameError('Computerspelers lezen geen berichten.');
  const pair = pairOf(player.id, to.id);
  const ins = await db.prepare('INSERT INTO dms (pair, from_id, to_id, name, text, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(pair, player.id, to.id, player.name, text, now).run();
  // af en toe oude berichten opruimen: per gesprek de laatste 200
  if (ins.meta.last_row_id % 25 === 0) {
    await db.prepare('DELETE FROM dms WHERE pair = ? AND id <= (SELECT id FROM dms WHERE pair = ? ORDER BY id DESC LIMIT 1 OFFSET 200)').bind(pair, pair).run();
  }
  // melding op de gsm van de ontvanger
  await markChat(db, { chan: 'dm', from: player.id, to: to.id, now });
  later((d) => notifyChats(d, now));
  return json({ ok: true });
});

// ---------- beheer ----------

function readTimes(body, w) {
  const out = {};
  if (body.startAt !== undefined && body.startAt !== '') {
    const t = typeof body.startAt === 'number' ? body.startAt : Date.parse(body.startAt);
    if (!Number.isFinite(t)) throw new GameError('Ongeldige startdatum.');
    out.start_at = t;
  }
  // prep_ms = vrede per speler vanaf zijn start (het seizoen zelf heeft geen einde meer: war_ms wordt niet gebruikt)
  if (body.peaceHours !== undefined && body.peaceHours !== '') out.prep_ms = Math.round(Number(body.peaceHours) * 3600000);
  if (body.speed !== undefined && body.speed !== '') out.speed = Math.min(1000, Math.max(0.1, Number(body.speed)));
  if (body.teamSize !== undefined && body.teamSize !== '') out.team_size = Math.min(8, Math.max(1, int(body.teamSize)));
  if (body.joinCode !== undefined) out.join_code = String(body.joinCode).trim() || null;
  // computerspelers: aantal en niveau (1 makkelijk, 2 normaal, 3 sterk)
  if (body.bots !== undefined && body.bots !== '') out.bots = Math.max(0, Math.min(BOT_MAX, int(body.bots)));
  if (body.botLevel !== undefined && body.botLevel !== '') out.bot_level = Math.max(1, Math.min(3, int(body.botLevel)));
  if ('prep_ms' in out && !(out.prep_ms >= 0)) throw new GameError('Ongeldige waarde voor de vrede.');
  if ('speed' in out && !(out.speed > 0)) throw new GameError('Ongeldige waarde voor speed.');
  return { ...w, ...out };
}

route('POST', '/admin/reset', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const w = readTimes(body, {
    start_at: now, prep_ms: 24 * 3600000, war_ms: 0 /* ongebruikt: het seizoen heeft geen einde */, speed: 1, team_size: 2, join_code: null, bots: 4, bot_level: 2,
  });
  const seed = int(body.seed) || Math.floor(Math.random() * 1e9);
  const size = WORLD_SIZE;
  const terrain = generateTerrain(seed, size);
  const camps = generateCamps(seed, size, terrain, CAMP_EXTRA);
  const stmts = ['world', 'teams', 'players', 'sessions', 'towns', 'camps', 'marches', 'support', 'reports', 'messages', 'battles', 'push_subs', 'vassals', 'replays', 'clan_invites', 'dms',
    'hills', 'hill_troops', 'relics', 'hill_log', 'relic_intel', 'relic_points', 'quests', 'quest_troops', 'xmas']
    .map((tb) => db.prepare(`DELETE FROM ${tb}`));
  stmts.push(db.prepare("DELETE FROM config WHERE k LIKE 'clan:%' OR k LIKE 'prey:%'")); // notities van de bots
  // welk volk had elke speler? De loting van het nieuwe seizoen geeft hem een ander (civdraw.js)
  const last = await getWorld(db);
  if (last && last.start_at <= now) await settleSeason(db, last, now); // titels en erelijst van het vorige seizoen, als dat nog niet gebeurd was (lukt dat niet, dan wist dit niets)
  if (last && now - last.start_at >= SEASON_MIN_MS) {
    const had = (await db.prepare("SELECT COALESCE(a.login, p.name) AS name, json_extract(t.state, '$.civ') AS civ FROM players p JOIN towns t ON t.player_id = p.id LEFT JOIN accounts a ON a.id = p.account_id WHERE p.bot = 0").all()).results;
    if (had.length) stmts.push(db.prepare('INSERT OR REPLACE INTO config (k, v) VALUES (?, ?)').bind(PREV_KEY, JSON.stringify(Object.fromEntries(had.map((r) => [r.name, r.civ])))));
  }
  // Een nieuwe wereld speelt met de regels van het nieuwste seizoen (SEASON_V): de eerste heuvelstad verschijnt 24 uur nadat de
  // eerste speler een monument heeft (hill_next = 0 tot dat monument er is, zie hillTick), daarna telkens 24 uur nadat de relikwie aankwam. 'Relikwieën verborgen' kiest de beheerder.
  // 'Twee vaste clans' idem (niets meegegeven = clans naar keuze).
  const on = (v) => v === true || v === 1 || v === '1';
  const opts = { v: SEASON_V, hiddenRelics: on(body.hiddenRelics), ...(on(body.fixedClans) ? { clans: 2 } : {}) };
  if (opts.clans) w.bots = 0; // computerspelers zouden een derde clan vormen
  stmts.push(db.prepare('INSERT INTO world (id, seed, size, start_at, prep_ms, war_ms, speed, team_size, join_code, created_at, bots, bot_level, hill_next, opts) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(seed, size, w.start_at, w.prep_ms, w.war_ms, w.speed, w.team_size, w.join_code, now, w.bots, w.bot_level,
      seasonRules({ opts }).firstOnMonument ? 0 : w.start_at + HILL.firstMs, JSON.stringify(opts)));
  for (const c of camps) {
    stmts.push(db.prepare('INSERT INTO camps (x, y, level, state) VALUES (?, ?, ?, ?)')
      .bind(c.x, c.y, c.level, JSON.stringify(freshCampState(Math.max(now, w.start_at)))));
  }
  await db.batch(stmts);
  if (on(body.quests)) await planQuests(db, await getWorld(db), now); // clanuitdagingen meteen inplannen
  // de computerspelers meteen aanmaken (ze halen de tijd sinds de start zelf in)
  await ensureBots(db, await getWorld(db), now, 5);
  return json({ ok: true, seed, camps: camps.length, rules: seasonRules({ opts }) });
});

route('POST', '/admin/update', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const cur = await getWorld(db);
  if (!cur) throw new GameError('Er is nog geen wereld.');
  const w = readTimes(body, cur);
  await db.prepare('UPDATE world SET start_at = ?, prep_ms = ?, speed = ?, team_size = ?, join_code = ?, bots = ?, bot_level = ? WHERE id = 1')
    .bind(w.start_at, w.prep_ms, w.speed, w.team_size, w.join_code, w.bots ?? 0, w.bot_level ?? 2).run();
  await ensureBots(db, await getWorld(db), now, 5);
  return json({ ok: true, world: worldInfo(w, now) });
});

route('GET', '/admin/status', { admin: true }, async ({ db, env, now }) => {
  const w = await getWorld(db);
  // speeltijd (ms, zie markSeen) en odd_*: de laatste keer dat er een verzoek kwam dat niet uit een gewone browser kwam
  // (script of gestuurde browser), in hoeveel verschillende minuten, met welke user-agent en de laatste zulke verzoeken
  const players = (await db.prepare(
    `SELECT p.id, p.name, p.team_id, p.last_seen, p.kill_pts, p.bot, p.stats, p.odd_at, p.odd_n, p.odd_ua, p.odd_log, p.hc_n, p.hc_at,
       (SELECT MAX(s.human_at) FROM sessions s WHERE s.player_id = p.id) AS human_at, t.name AS team
     FROM players p LEFT JOIN teams t ON t.id = p.team_id ORDER BY p.team_id`,
  ).all()).results.map(({ stats, odd_log: log, ...p }) => {
    let odd = [];
    try { odd = JSON.parse(log || '[]'); } catch { /* leeg */ }
    return { ...p, play: parseStats(stats).play || 0, odd_log: Array.isArray(odd) ? odd : [] };
  });
  const marches = await db.prepare('SELECT COUNT(*) AS c FROM marches').first();
  // menscontrole (human.js): de schakelaars zoals ze op de echte site gelden (https), en of Turnstile ingesteld is
  const guard = { ...guardOf(w, new URL('https://x/')), turnstile: !!turnstileSite(env), set: !!(w && w.guard) };
  return json({ world: w && { ...w, ...worldInfo(w, now), join_code: w.join_code }, players, marches: marches.c, guard, quests: w ? await questPublic(db, w, { team_id: 0 }) : null, now });
});

// menscontrole aan/uit (human.js): strict = enkel gewone browsers, human = 'Speel je nog?' om de 30 minuten
route('POST', '/admin/guard', { admin: true }, async ({ db, request }) => {
  const body = await readJson(request);
  const g = { strict: body.strict !== false, human: body.human !== false };
  await db.prepare('UPDATE world SET guard = ? WHERE id = 1').bind(JSON.stringify(g)).run();
  return json({ ok: true, guard: g });
});

// ruilgeschiedenis (s.trades, zie doTrade) van wie je zoekt: een deel van de naam van de speler of van zijn stad
route('GET', '/admin/trades', { admin: true }, async ({ db, url }) => {
  const name = (url.searchParams.get('name') || '').trim().slice(0, 40);
  if (!name) throw new GameError('Geef de naam van de speler of van zijn stad.');
  const list = (await db.prepare(
    `SELECT p.name, t.name AS town, json_extract(t.state, '$.trades') AS trades FROM players p JOIN towns t ON t.player_id = p.id
     WHERE p.bot = 0 AND (instr(lower(p.name), lower(?)) > 0 OR instr(lower(t.name), lower(?)) > 0) ORDER BY p.name LIMIT 10`,
  ).bind(name, name).all()).results;
  if (!list.length) throw new GameError(`Niet gevonden: ${name}.`, 404);
  return json({ players: list.map((p) => ({ ...p, trades: JSON.parse(p.trades || '[]') })) });
});

// een clan naar een andere (willekeurige, verre) plek op de wereldkaart verplaatsen
route('POST', '/admin/relocate', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const name = String(body.team || '').trim();
  if (!name) throw new GameError('Geef de naam van de clan.');
  const r = await relocateTeam(db, await getWorld(db), /^\d+$/.test(name) ? Number(name) : name, now);
  if (!r) throw new GameError('Die clan (of een plek ervoor) werd niet gevonden.');
  return json({ ok: true, ...r });
});

// een titel met de hand geven (bv. van een seizoen waarvan de cijfers niet bewaard zijn)
route('POST', '/admin/title', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  return json({ ok: true, ...(await giveTitle(db, String(body.name || '').trim(), String(body.id || ''), now)) });
});

// een speler is zijn wachtwoord kwijt: een tijdelijk wachtwoord om door te geven (hij wijzigt het daarna zelf)
route('POST', '/admin/password', { admin: true }, async ({ db, request }) => {
  const body = await readJson(request);
  return json({ ok: true, ...(await resetPassword(db, String(body.name || '').trim())) });
});

// spelers die niet meer meespelen uit het spel halen (naam van de speler of van zijn stad; een lege clan verdwijnt mee)
route('POST', '/admin/remove', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const names = (Array.isArray(body.names) ? body.names : [body.name]).map((n) => String(n ?? '').trim()).filter(Boolean).slice(0, 10);
  if (!names.length) throw new GameError('Geef de naam van de speler of van zijn stad.');
  const r = await removePlayers(db, await getWorld(db), names, now);
  if (!r.removed.length) throw new GameError(`Niet gevonden${r.unclear.length ? ' (of niet eenduidig)' : ''}: ${names.join(', ')}.`);
  return json({ ok: true, ...r });
});

// het seizoen afsluiten zonder winnaar: het spel stopt (zoals bij een clan met 4 relikwieën) en iedereen ziet het seizoensoverzicht
route('POST', '/admin/end', { admin: true }, async ({ db, now }) => {
  const world = await getWorld(db);
  if (!world) throw new GameError('Er is nog geen wereld.');
  if (world.ended_at) throw new GameError('Het seizoen is al afgelopen.');
  await endSeason(db, world, now);
  await settleSeason(db, world, now);
  return json({ ok: true, endedAt: now });
});

// clanuitdagingen: { on: true } = de zes rondes inplannen, { on: false } = stoppen (gewonnen buffs blijven), { next: minuten } = om te
// proberen: de volgende ronde meteen aankondigen, ze begint over zoveel minuten
route('POST', '/admin/quests', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const world = await getWorld(db);
  if (!world) throw new GameError('Er is nog geen wereld.');
  if (body.next !== undefined) {
    if (world.quests !== 1) throw new GameError('Zet de clanuitdagingen eerst aan.');
    await hurryQuest(db, world, int(body.next), now);
    await questTick(db, world, now);
  } else if (body.on) await planQuests(db, world, now);
  else await stopQuests(db, world, now);
  return json({ ok: true, quests: await questPublic(db, world, { team_id: 0 }) });
});

// kerstverhaal: { on: true, days } = beginnen, { on: false } = stoppen, { next: true } = om te proberen: meteen naar het volgende hoofdstuk
route('POST', '/admin/xmas', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const world = await getWorld(db);
  if (!world) throw new GameError('Er is nog geen wereld.');
  if (body.next) { if (world.xmas !== 1) throw new GameError('Zet het kerstverhaal eerst aan.'); await skipXmas(db, world, now); }
  else if (body.on) { await startXmas(db, world, now, Number(body.days) || undefined); await xmasTick(db, world, now); }
  else await stopXmas(db, world, now);
  return json({ ok: true, xmas: world.xmas });
});

route('POST', '/admin/message', { admin: true }, async ({ db, request, now }) => {
  const body = await readJson(request);
  const text = String(body.text || '').trim().slice(0, 300);
  if (!text) throw new GameError('Leeg bericht.');
  await leaderMessage(db, text, now);
  return json({ ok: true });
});

export const _test = { routes };

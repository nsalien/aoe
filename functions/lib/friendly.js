// Vriendschappelijke slag tussen clanleden: je daagt een clanlid uit met je huidige leger (thuis), als aanvaller of als
// verdediger. De slag speelt in de echte stad van de verdediger (muren, poorten, torens, smidse en onderzoek van beide
// kanten), live zoals een belegering (fieldbattle.js), maar zonder gevolgen: niemand verliest troepen, buit of punten.
// Zo kan een clan tactieken uitproberen en zien of een aanval op een ommuurde stad te winnen is.
//
// Eén rij in `battles` (target_kind = 'friendly', target_id = de stad van de verdediger, march_id = 0):
//   status 'invite' = de uitdaging (choose_until = tot wanneer je kan antwoorden). De uitdager heeft al een modus ('manual'),
//                     het uitgedaagde clanlid nog niet (NULL): zo weet iedereen wie wie uitdaagde, zonder extra kolom.
//   status 'live'   = aanvaard: createBattle met de legers van dat moment (wie de computer kiest, krijgt de AI).
//   status 'done'   = gespeeld, geweigerd, ingetrokken of verlopen (result.friendly + declined/withdrawn/expired).
// Bij het aanvaarden rekent de server ook uit wat de automatische slag (resolveBattle, zoals bij een echte aanval die
// niemand bestuurt) gezegd had (meta.auto): het eindscherm toont beide, zodat je ziet hoe ze verschillen.
import { GameError } from './http.js';
import { loadBattle, saveBattle, publicBattle, sides, townView, isOnline, restCtx } from './game.js';
import { vapidKeys, notifyPlayer } from './push.js';
import { ensureTerritory, advance, bLevel, effectiveWall, towerDefense, townBaseDef } from '../../public/shared/sim.js';
import { resolveBattle, countUnits, subtractUnits } from '../../public/shared/battle.js';
import { createBattle, battleOutcome } from '../../public/shared/fieldbattle.js';
import { FRIENDLY, UNITS } from '../../public/shared/rules.js';

const roleOf = (b, pid) => (b.att_player === pid ? 'att' : b.def_player === pid ? 'def' : null);
// wie daagde uit? (die kant heeft al een modus; het uitgedaagde clanlid kiest bij het aanvaarden)
const challengerRole = (b) => (b.att_mode ? 'att' : 'def');
const troops = (u) => Object.entries(u || {}).reduce((a, [k, n]) => a + (UNITS[k] && n > 0 ? n : 0), 0);
const sumGroups = (groups) => {
  const o = {};
  for (const g of groups) for (const [k, n] of Object.entries(g || {})) if (n > 0) o[k] = (o[k] || 0) + n;
  return o;
};

// in een (andere) slag bezig? Een uitdaging die nog openstaat telt niet.
async function busyIn(db, ids, except = 0) {
  const q = ids.map(() => '?').join(', ');
  return db.prepare(`SELECT id, att_player, def_player FROM battles WHERE (att_player IN (${q}) OR def_player IN (${q})) AND status IN ('choose', 'live') AND id != ? LIMIT 1`)
    .bind(...ids, ...ids, except).first();
}

// stad (bijgerekend tot nu) en speler, voor beide kanten in één vraag
async function loadSides(db, world, ids, now) {
  const rows = (await db.prepare(
    `SELECT t.id, t.name, t.x, t.y, t.state, p.id AS pid, p.name AS pname, p.team_id, p.last_seen, p.bot, tm.color
     FROM towns t JOIN players p ON p.id = t.player_id LEFT JOIN teams tm ON tm.id = p.team_id WHERE p.id IN (?, ?)`,
  ).bind(ids[0], ids[1]).all()).results;
  const out = {};
  for (const r of rows) {
    const s = JSON.parse(r.state);
    ensureTerritory(s, r.id);
    advance(s, now, world.speed);
    out[r.pid] = { ...r, s };
  }
  return out;
}

// ---------- uitdagen ----------
export async function challengeFriendly(db, world, player, toId, role, now) {
  if (role !== 'att' && role !== 'def') throw new GameError('Kies of je aanvalt of verdedigt.');
  const to = await db.prepare('SELECT id, name, team_id, bot FROM players WHERE id = ?').bind(toId).first();
  if (!to || to.id === player.id) throw new GameError('Speler niet gevonden.', 404);
  if (to.bot) throw new GameError('Computerspelers doen niet mee aan vriendschappelijke slagen.');
  if (to.team_id !== player.team_id) throw new GameError('Je kan enkel een clanlid uitdagen.');
  // openstaande uitdagingen en slagen van jou of je clanlid
  const open = (await db.prepare(
    `SELECT id, status, att_player, def_player, att_mode, def_mode, target_kind, choose_until FROM battles
     WHERE (att_player IN (?, ?) OR def_player IN (?, ?)) AND status IN ('invite', 'choose', 'live')`,
  ).bind(player.id, to.id, player.id, to.id).all()).results;
  for (const b of open) {
    const mine = b.att_player === player.id || b.def_player === player.id;
    if (b.status !== 'invite') {
      if (mine) throw new GameError('Je zit al in een slag. Rond die eerst af.');
      continue; // je clanlid zit in een slag: dat merkt hij wel bij het aanvaarden
    }
    if (b.choose_until <= now) continue; // verlopen (wordt nog opgeruimd)
    const both = [b.att_player, b.def_player].includes(player.id) && [b.att_player, b.def_player].includes(to.id);
    const byMe = (b.att_mode ? b.att_player : b.def_player) === player.id;
    if (both) throw new GameError(byMe ? `Je daagde ${to.name} al uit. Wacht op een antwoord.` : `${to.name} daagde jou al uit: antwoord in het Team-venster.`);
    if (mine && byMe) throw new GameError('Je wacht nog op een antwoord op je andere uitdaging. Trek die eerst in.');
  }
  const attP = role === 'att' ? player.id : to.id; const defP = role === 'att' ? to.id : player.id;
  const sidesNow = await loadSides(db, world, [attP, defP], now);
  const A = sidesNow[attP]; const D = sidesNow[defP];
  if (!A || !D) throw new GameError('Een van jullie heeft nog geen stad.');
  if (troops(A.s.units) <= 0) throw new GameError(role === 'att' ? 'Je hebt geen soldaten thuis om mee aan te vallen.' : `${to.name} heeft geen soldaten thuis om mee aan te vallen.`);
  const ins = await db.prepare(
    `INSERT INTO battles (march_id, att_player, def_player, target_kind, target_id, title, status, choose_until, att_mode, def_mode, created_at, updated_at)
     VALUES (0, ?, ?, 'friendly', ?, ?, 'invite', ?, ?, ?, ?, ?)`,
  ).bind(attP, defP, D.id, D.name, now + FRIENDLY.inviteMs, role === 'att' ? 'manual' : null, role === 'def' ? 'manual' : null, now, now).run();
  const b = await loadBattle(db, ins.meta.last_row_id);
  return { battle: publicBattle(b, role), msg: `Uitdaging verstuurd naar ${to.name}: ${Math.round(FRIENDLY.inviteMs / 60000)} minuten om te antwoorden.`, to: to.id };
}

// melding op de gsm van het uitgedaagde clanlid (soort 'chat': een bericht van een speler)
export async function notifyChallenge(db, battleId, now) {
  const b = await db.prepare(
    `SELECT b.id, b.att_player, b.def_player, b.att_mode, b.title, b.choose_until, a.name AS att_name, d.name AS def_name
     FROM battles b JOIN players a ON a.id = b.att_player JOIN players d ON d.id = b.def_player WHERE b.id = ? AND b.status = 'invite'`,
  ).bind(battleId).first();
  if (!b) return 0;
  const byAtt = !!b.att_mode;
  const to = byAtt ? b.def_player : b.att_player; const from = byAtt ? b.att_name : b.def_name;
  return notifyPlayer(db, await vapidKeys(db), to, {
    tag: `friendly-${b.id}`, url: '/?chat=team',
    title: `${from} daagt je uit!`,
    body: byAtt ? `Vriendschappelijke slag: ${from} valt jouw stad ${b.title} aan. Zonder gevolgen. Antwoord in het Team-venster.`
      : `Vriendschappelijke slag: val ${b.title} van ${from} aan met je leger. Zonder gevolgen. Antwoord in het Team-venster.`,
  }, Math.max(60, Math.round((b.choose_until - now) / 1000)), 'chat');
}

// ---------- antwoorden: aanvaarden (zelf of de computer), weigeren, of je eigen uitdaging intrekken ----------
export async function answerFriendly(db, world, player, id, accept, mode, now) {
  const b = await loadBattle(db, id);
  if (!b || b.target_kind !== 'friendly') throw new GameError('Deze uitdaging bestaat niet (meer).', 404);
  const role = roleOf(b, player.id);
  if (!role) throw new GameError('Dit is niet jouw uitdaging.', 403);
  if (b.status === 'live' && accept) return { battle: publicBattle(b, role) };
  if (b.status !== 'invite') throw new GameError('Deze uitdaging is niet meer geldig.');
  const challenger = challengerRole(b) === role;
  const close = async (why) => {
    b.status = 'done'; b.result = { friendly: true, [why]: true }; b.state = null;
    await saveBattle(db, b, now);
  };
  if (!accept) {
    await close(challenger ? 'withdrawn' : 'declined');
    return { battle: publicBattle(b, role), msg: challenger ? 'Uitdaging ingetrokken.' : 'Uitdaging geweigerd.' };
  }
  if (challenger) throw new GameError('Wacht op het antwoord van je clanlid.');
  if (now >= b.choose_until) { await close('expired'); throw new GameError('Deze uitdaging is verlopen.'); }
  if (mode !== 'manual' && mode !== 'auto') throw new GameError('Kies zelf besturen of de computer.');

  const other = role === 'att' ? b.def_player : b.att_player;
  const busy = await busyIn(db, [b.att_player, b.def_player], b.id);
  if (busy) throw new GameError(busy.att_player === player.id || busy.def_player === player.id ? 'Je zit al in een slag. Rond die eerst af.' : 'Je clanlid zit nu in een andere slag. Probeer het straks opnieuw.');
  const S = await loadSides(db, world, [b.att_player, b.def_player], now);
  const A = S[b.att_player]; const D = S[b.def_player];
  if (!A || !D) { await close('expired'); throw new GameError('Een van jullie heeft geen stad meer.'); }
  if (A.team_id !== D.team_id) { await close('expired'); throw new GameError('Jullie zitten niet meer in dezelfde clan.'); }
  const att = {};
  for (const [k, n] of Object.entries(A.s.units || {})) if (n > 0 && UNITS[k]) att[k] = n;
  if (troops(att) <= 0) throw new GameError(role === 'att' ? 'Je hebt geen soldaten meer thuis om mee aan te vallen.' : `${A.pname} heeft geen soldaten meer thuis om mee aan te vallen.`);
  // de verdediger: zijn troepen thuis + versterking van anderen in zijn stad (zoals bij een echte aanval)
  const sup = (await db.prepare('SELECT id, units FROM support WHERE host_town = ? AND player_id != ?').bind(D.id, A.pid).all()).results;
  const defGroups = [{ key: 'home', units: { ...D.s.units } }, ...sup.map((r) => ({ key: r.id, units: JSON.parse(r.units) }))];
  const ctx = {
    attSmithy: bLevel(A.s, 'smithy'), defSmithy: bLevel(D.s, 'smithy'), wall: effectiveWall(D.s), towerDef: towerDefense(D.s), baseDef: townBaseDef(D.s),
    attTech: A.s.tech || null, defTech: D.s.tech || null,
  };
  // wat de automatische slag gezegd had (zoals een echte aanval die niemand zelf bestuurt)
  const auto = resolveBattle({ ...ctx, attUnits: att, groups: defGroups });
  // de uitdager bestuurt zelf als hij online is; anders leidt de computer tot hij de slag opent en het overneemt
  const chMode = isOnline(role === 'att' ? D : A, now) ? 'manual' : 'auto';
  b.att_mode = role === 'att' ? mode : chMode;
  b.def_mode = role === 'def' ? mode : chMode;
  const state = createBattle({
    kind: 'town', att, defGroups, town: D.s, townId: D.id, dir: { x: A.x - D.x, y: A.y - D.y },
    smithyA: ctx.attSmithy, smithyD: ctx.defSmithy, techA: ctx.attTech, techD: ctx.defTech, civA: A.s.civ || null,
    aiAtt: b.att_mode !== 'manual', aiDef: b.def_mode !== 'manual', now,
  });
  const sd = sides(A.pname, A.color, D.pname, D.color); // zelfde clan: de aanvaller krijgt een andere kleur
  state.meta = {
    friendly: true, attInit: att, defInit: Object.fromEntries(defGroups.map((g) => [g.key, g.units])),
    style: { civ: D.s.civ, age: bLevel(D.s, 'tc') }, level: 0, view: townView(D.s, D.id), att: sd.att, def: sd.def,
    ctx, players: { att: A.pid, def: D.pid },
    auto: { attWins: !!auto.attWins, attLost: auto.attLost, defLost: sumGroups(auto.groupsLost.map((g) => g.units)) },
  };
  b.status = 'live';
  b.state = state;
  await saveBattle(db, b, now);
  return { battle: publicBattle(b, role), other };
}

// ---------- einde: enkel de uitslag (niets verandert in het spel) + een bericht in de clanchat ----------
export async function finishFriendly(db, world, b, state, now, abandoned) {
  const meta = state.meta || {};
  const o = battleOutcome(state);
  let attWins = o.attWins; let attLeft = o.attLeft;
  let defLeftG = Object.keys(meta.defInit || {}).map((k) => ({ key: k, units: (o.defLeft && o.defLeft[k]) || {} }));
  // niemand keek nog: de rest van de slag automatisch, met wat er in het live deel gebeurde (bres, gesloopte torens)
  if (abandoned && state.over == null && meta.ctx) {
    const rr = resolveBattle({ ...restCtx(meta.ctx, state), attUnits: attLeft, groups: defLeftG });
    attWins = rr.attWins; attLeft = rr.attLeft; defLeftG = rr.groupsLeft;
  }
  const defInit = sumGroups(Object.values(meta.defInit || {}));
  const defLeft = sumGroups(defLeftG.map((g) => g.units));
  const attLost = subtractUnits(meta.attInit || {}, attLeft); const defLost = subtractUnits(defInit, defLeft);
  b.status = 'done';
  b.result = {
    friendly: true, auto: abandoned, attWins: !!attWins, attLost, defLost, loot: {}, retreat: o.retreat,
    att: meta.att ? meta.att.name : '?', def: meta.def ? meta.def.name : '?', attN: troops(meta.attInit), defN: troops(defInit),
    pred: meta.auto || null, players: meta.players || null,
  };
  b.state = state;
  await saveBattle(db, b, now);
  // de clan hoort hoe het afliep (ook wie niet meespeelde); beide spelers zitten normaal in dezelfde clan
  try {
    const r = b.result;
    const teams = (await db.prepare('SELECT DISTINCT team_id FROM players WHERE id IN (?, ?) AND team_id IS NOT NULL').bind(b.att_player, b.def_player).all()).results;
    const town = b.title;
    const p = r.pred;
    const text = `Vriendschappelijke slag bij ${town}: ${r.att} (aanvaller, ${r.attN} troepen) tegen ${r.def} (${r.defN} troepen). `
      + `${r.attWins ? `${r.att} won` : `${r.def} hield stand`}${r.retreat ? ' (de aanvaller trok zich terug)' : ''}. `
      + `Gesneuveld: ${r.att} ${countUnits(attLost)}, ${r.def} ${countUnits(defLost)}.`
      + (p ? ` Automatisch berekend had ${p.attWins ? 'de aanvaller' : 'de verdediger'} gewonnen (${r.att} −${countUnits(p.attLost)}, ${r.def} −${countUnits(p.defLost)}).` : '');
    for (const t of teams) {
      await db.prepare("INSERT INTO messages (channel, player_id, name, text, created_at) VALUES (?, 0, 'Clan', ?, ?)").bind(`team:${t.team_id}`, text, now).run();
    }
  } catch (e) { console.error('friendly chat', e && e.message); }
}

// een uitdaging waarop niemand (op tijd) antwoordde
export async function expireFriendly(db, b, now) {
  b.status = 'done'; b.result = { friendly: true, expired: true }; b.state = null;
  await saveBattle(db, b, now);
}

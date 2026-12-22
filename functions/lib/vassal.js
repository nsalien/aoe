// Edelmannen, trouw en vazallen.
// Elke stad heeft trouw (0-100, in towns.state.loy; ontbreekt = 100). Wint een aanvaller met een edelman, dan daalt de trouw
// één keer: op een stad met volle trouw LOYALTY.first (-50), anders nobleHit(Adelshof van de aanvaller) (-30, of -35 met
// Adelshof 3); daarna herstelt de trouw LOYALTY.unrestMs (12 u) niet (onrust, s.unrest). Per aanval telt hooguit
// LOYALTY.perAttack (1) edelman (sinds 17/12; /march weigert er meer): verder verlagen = een nieuwe aanval.
// Wie de trouw op 0 brengt, maakt de stad zijn vazal (ook als anderen het meeste deden):
//   - ze stuurt om de VASSAL.tributeMs een karavaan met schatting (VASSAL.tribute = de helft van haar productie) naar haar heer;
//   - ze kan haar heer en diens clanleden niet aanvallen (en de heer haar niet);
//   - een bot-vazal stuurt zijn heer ook versterking als die aangevallen wordt (bots.js);
//   - de heer krijgt een deel van haar punten (scoreShare).
// Vrij komen: vanzelf na VASSAL.ms (3 dagen, `until`), eerder als een clanlid van de vazal de heer verslaat (liberateByAttack),
// of als de heer of de vazal het spel verlaat. Daarna is de stad LOYALTY.shieldMs beschermd tegen edelmannen.
// (Vazallen van 3/12/2026 zonder einddatum (until = 0) kregen er een via migratie 0018: since + 3 dagen.)
import { LOYALTY, VASSAL, RES, nobleHit, loyaltyAfterNobles } from '../../public/shared/rules.js';
import { rates, isVassal, loyalty, loyaltyRegen, bLevel } from '../../public/shared/sim.js';
import { mutateTown, addReport, travelMs } from './game.js';
import { hillPlayerGone } from './hill.js';
import { MARKET } from '../../public/shared/rules.js';

// waarom de edelmannen van deze aanval niets kunnen doen (of null als het wel mag).
// Sinds 7/12/2026 geldt er geen grens meer op de grootte van de stad (vroeger: niet onder 45% van jouw punten).
export function nobleBlock(s, t, lordCount) {
  if (isVassal(s, t)) return 'Deze stad is al vazal.';
  if (s.loyShield && s.loyShield > t) return 'Deze stad is net bevrijd en nog beschermd tegen edelmannen.';
  if (lordCount >= VASSAL.maxPerLord) return `Je hebt al ${VASSAL.maxPerLord} vazallen.`;
  return null;
}

// Pas de trouw aan na een gewonnen aanval (in de mutateTown van de verdediger). Geeft een samenvatting terug.
// att = { playerId, name, townId, town, court } (court = niveau van het Adelshof van de aanvaller)
// Hoeveel edelmannen er ook meekwamen (een leger dat vóór 17/12 vertrok), de trouw daalt één keer: één edelman per aanval.
export function applyNobles(s, t, nobles, att, lordCount) {
  if (!nobles) return null;
  const why = nobleBlock(s, t, lordCount);
  const before = Math.floor(loyalty(s));
  if (why) return { nobles, before, after: before, blocked: why };
  const hit = nobleHit(att.court);
  const v = loyalty(s);
  const first = v >= LOYALTY.max;
  const after = loyaltyAfterNobles(v, nobles, att.court);
  s.loy = after;
  // nobles = hoeveel er meekwamen, used = hoeveel er de trouw verlaagden (1); (de trouw herstelde intussen een fractie)
  const out = { nobles, used: Math.min(nobles, LOYALTY.perAttack), before, after: Math.floor(after), hit, first, conquered: after < 1, slow: true };
  // slow: sinds 22/12/2026 traint een stad met minder dan 100 trouw haar leger trager (LOYALTY.trainSpeed, trainFactor in sim.js)
  // onrust: de trouw herstelt LOYALTY.unrestMs niet (elke nieuwe edelman begint opnieuw)
  if (!out.conquered) out.unrest = s.unrest = Math.max(s.unrest || 0, t + LOYALTY.unrestMs);
  if (out.conquered) {
    delete s.unrest;
    s.loy = 0;
    s.vas = { lord: att.playerId, lname: att.name, ltown: att.townId, ltname: att.town, since: t, until: t + VASSAL.ms };
  }
  return out;
}

// het laatste rapport van een aanvaller tegen deze stad waarin hij won en een edelman overleefde (of null)
async function lastNobleWin(db, attId, townName, since = 0) {
  const reps = (await db.prepare("SELECT id, created_at, data FROM reports WHERE player_id = ? AND kind = 'attack' AND created_at >= ? ORDER BY id DESC LIMIT 100")
    .bind(attId, since).all()).results;
  for (const r of reps) {
    const d = JSON.parse(r.data);
    const alive = d.type === 'battle' && d.attWins && d.defender && d.defender.town === townName
      ? ((d.attUnits || {}).noble || 0) - ((d.attLost || {}).noble || 0) : 0;
    if (alive > 0) return { id: r.id, t: r.created_at, d, alive };
  }
  return null;
}

// Eenmalige correctie (ONE_OFF in relocate.js): een gewonnen aanval waarbij de edelman overleefde maar niets deed omdat de
// 45%-regel de verdediger na de slag telde, zonder zijn gesneuvelde troepen (opgelost 6/12, zie applyNobles).
// fix = { attacker: naam van de speler, town: naam van de stad, since: rapporten vanaf dit tijdstip }.
// Neemt het laatste rapport van die aanvaller tegen die stad waarin hij won en een edelman overleefde, en verlaagt de trouw
// alsof het toen gebeurde (zelfde regels als applyNobles, met het herstel sindsdien). Wat nu nog geldt (al vazal, beschermd,
// al 2 vazallen), telt wel. Aanvaller (en een echte verdediger) krijgen een bericht.
export async function fixBlockedNoble(db, world, fix, now) {
  const att = await db.prepare('SELECT p.id, p.name, t.id AS tid, t.name AS town, t.state FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = ?')
    .bind(fix.attacker).first();
  const def = await db.prepare('SELECT t.id, t.name, t.player_id, p.bot FROM towns t JOIN players p ON p.id = t.player_id WHERE t.name = ?').bind(fix.town).first();
  if (!att || !def) return { skipped: 'speler of stad niet gevonden' };
  const rep = await lastNobleWin(db, att.id, def.name, fix.since);
  // lukt het niet, dan hoort de aanvaller waarom (zo is de uitkomst altijd te zien)
  const skip = async (why, extra = {}) => {
    await addReport(db, att.id, now, 'info', `Nagekeken: trouw van ${def.name}`, {
      type: 'info', text: `De spelleider keek na waarom je edelman bij ${def.name} de trouw niet verlaagde: ${why}`,
    });
    return { ...extra, skipped: why };
  };
  if (!rep) return skip('er is geen gewonnen aanval op die stad gevonden waarin een edelman overleefde.');
  const { d, alive } = rep;
  if (d.noble && !d.noble.blocked) return skip(`bij je laatste aanval zakte de trouw wel (van ${d.noble.before} naar ${d.noble.after}).`, { report: rep.id });
  if (d.noble && !/kleiner/.test(d.noble.blocked)) { // een andere (terechte) reden
    return skip(`dat was terecht volgens de regels: ${d.noble.blocked}`, { report: rep.id });
  }
  const court = bLevel(JSON.parse(att.state), 'court');
  const lc = await lordCount(db, att.id);
  const { town, result: r } = await mutateTown(db, world, def.id, now, (s) => {
    const why = nobleBlock(s, now, lc); // wat nu nog geldt
    if (why) return { skipped: why };
    const before = d.noble ? d.noble.before : LOYALTY.max;
    let v = before;
    for (let i = 0; i < alive && v > 0; i++) v -= v >= LOYALTY.max ? LOYALTY.first : nobleHit(court);
    const then = Math.max(0, v);
    if (then < 1) {
      s.loy = 0;
      s.vas = { lord: att.id, lname: att.name, ltown: att.tid, ltname: att.town, since: now, until: now + VASSAL.ms };
      return { before, then: 0, now: 0, conquered: true };
    }
    // sindsdien herstelde de trouw (zoals accrue in sim.js)
    const cur = loyalty(s);
    const want = Math.min(LOYALTY.max, then + loyaltyRegen(s) * (Math.max(0, now - rep.t) / 3600000) * world.speed);
    if (want >= cur) return { skipped: 'al hersteld', before, then: Math.floor(then), now: Math.floor(cur) };
    s.loy = want;
    return { before, then: Math.floor(then), now: Math.floor(want) };
  });
  if (r.skipped) {
    return skip(r.now != null ? `de trouw zou intussen al volledig hersteld zijn (nu ${r.now}).`
      : `de trouw kan nu niet verlaagd worden. ${r.skipped}`, { report: rep.id, ...r });
  }
  const out = { report: rep.id, nobles: alive, ...r };
  if (r.conquered) {
    await addVassal(db, def.id, def.player_id, town.state, now);
    await hillPlayerGone(db, world, def.player_id, now, 'vassal');
  }
  const what = r.conquered ? `${def.name} is nu je vazal.`
    : `De trouw zakte toen van ${r.before} naar ${r.then}; met het herstel sindsdien is ze nu ${r.now}.`;
  await addReport(db, att.id, now, 'info', `Rechtgezet: trouw van ${def.name}`, {
    type: 'info',
    text: `Bij je gewonnen aanval op ${def.name} overleefde je edelm${alive > 1 ? 'annen' : 'an'}, maar door een fout in het spel zakte de trouw niet. Dat is rechtgezet. ${what}`,
  });
  if (!def.bot) {
    await addReport(db, def.player_id, now, 'info', `Rechtgezet: trouw van ${def.name}`, {
      type: 'info',
      text: `${att.name} won een aanval op ${def.name} met een edelman die overleefde, maar door een fout in het spel zakte de trouw niet. Dat is rechtgezet. ${r.conquered ? `${def.name} is nu vazal van ${att.name}.` : `De trouw is nu ${r.now}.`}`,
    });
  }
  return out;
}

// Eenmalig (ONE_OFF): de trouw van een stad op een vaste waarde zetten (enkel omlaag, niet bij een vazal).
// o = { town: naam van de stad, value, tell: naam van de speler die een bericht krijgt,
//       unrestOf: { attacker, since } = ook de onrust zetten: tot LOYALTY.unrestMs na de laatste gewonnen aanval van die speler
//       met een levende edelman op deze stad }.
export async function setLoyalty(db, world, o, now) {
  const def = await db.prepare('SELECT t.id, t.name FROM towns t WHERE t.name = ?').bind(o.town).first();
  if (!def) return { skipped: 'stad niet gevonden' };
  let until = 0;
  if (o.unrestOf) {
    const a = await db.prepare('SELECT id FROM players WHERE name = ?').bind(o.unrestOf.attacker).first();
    const rep = a ? await lastNobleWin(db, a.id, def.name, o.unrestOf.since) : null;
    if (rep) until = rep.t + LOYALTY.unrestMs;
  }
  const { result: r } = await mutateTown(db, world, def.id, now, (s) => {
    if (isVassal(s, now)) return { skipped: 'al vazal' };
    const cur = loyalty(s);
    const calm = until > now; // nog onrust
    if (cur <= o.value && !calm) return { skipped: 'al even laag of lager', now: Math.floor(cur) };
    if (cur > o.value) s.loy = o.value;
    if (calm) s.unrest = Math.max(s.unrest || 0, until);
    return { before: Math.floor(cur), now: Math.floor(loyalty(s)), regen: loyaltyRegen(s) * world.speed, unrest: calm ? s.unrest : 0 };
  });
  const p = !r.skipped && o.tell ? await db.prepare('SELECT id FROM players WHERE name = ?').bind(o.tell).first() : null;
  if (p) {
    const per = String(Math.round(r.regen * 10) / 10).replace('.', ',');
    const left = Math.max(1, Math.round((r.unrest - now) / 3600000));
    await addReport(db, p.id, now, 'info', `Rechtgezet: trouw van ${def.name} is ${r.now}`, {
      type: 'info',
      text: r.unrest
        ? `De trouw van ${def.name} staat nu op ${r.now}, zoals meteen na je edelman. Na een edelman is er ${LOYALTY.unrestMs / 3600000} uur onrust: de trouw herstelt dan niet. Bij ${def.name} duurt dat nog ±${left} uur (${LOYALTY.unrestMs / 3600000} uur na je aanval); daarna herstelt ze met ${per} per uur.`
        : `De trouw van ${def.name} staat nu op ${r.now}, zoals meteen na je edelman. Vanaf nu herstelt ze vanzelf met ${per} per uur.`,
    });
  }
  return { town: def.name, ...r };
}

// Eenmalig (ONE_OFF): een stad meteen vazal maken van een speler, zoals na een geslaagde edelman (3 dagen, schatting, heuvelstad).
// o = { town: naam van de stad, lord: naam van de speler die heer wordt }. Niet als de stad al vazal is (van wie ook).
// De heer krijgt een bericht (de vazal ook, als het geen computerspeler is).
export async function makeVassal(db, world, o, now) {
  const lord = await db.prepare('SELECT p.id, p.name, t.id AS tid, t.name AS town FROM players p JOIN towns t ON t.player_id = p.id WHERE p.name = ?')
    .bind(o.lord).first();
  const def = await db.prepare('SELECT t.id, t.name, t.player_id, p.name AS pname, p.bot FROM towns t JOIN players p ON p.id = t.player_id WHERE t.name = ?')
    .bind(o.town).first();
  if (!lord || !def) return { skipped: 'speler of stad niet gevonden' };
  if (lord.id === def.player_id) return { skipped: 'dezelfde speler' };
  const { town, result: r } = await mutateTown(db, world, def.id, now, (s) => {
    if (isVassal(s, now)) return { skipped: `al vazal van ${s.vas.lname}` };
    s.loy = 0;
    delete s.unrest;
    delete s.loyShield;
    s.vas = { lord: lord.id, lname: lord.name, ltown: lord.tid, ltname: lord.town, since: now, until: now + VASSAL.ms };
    return { until: s.vas.until };
  });
  if (r.skipped) return { town: def.name, ...r };
  await addVassal(db, def.id, def.player_id, town.state, now);
  // een vazal doet niet mee om de heuvelstad (zoals na een gewone edelman)
  await hillPlayerGone(db, world, def.player_id, now, 'vassal');
  const days = VASSAL.ms / 86400000;
  await addReport(db, lord.id, now, 'info', `${def.name} is nu je vazal`, {
    type: 'info',
    text: `Je aanval op ${def.name} had de stad je vazal moeten maken, maar de puntengrens (45%) hield dat tegen. `
      + `Die grens bestaat niet meer en dat is rechtgezet: ${def.name} is nu ${days} dagen je vazal en stuurt je om de `
      + `${VASSAL.tributeMs / 3600000} uur ${Math.round(VASSAL.tribute * 100)}% van haar productie.`,
  });
  if (!def.bot) {
    await addReport(db, def.player_id, now, 'info', `${def.name} is nu vazal van ${lord.name}`, {
      type: 'info', text: `${def.name} is nu ${days} dagen vazal van ${lord.name} (rechtgezet door de spelleider).`,
    });
  }
  return { town: def.name, lord: lord.name, ...r };
}

export async function lordCount(db, playerId) {
  const r = await db.prepare('SELECT COUNT(*) AS c FROM vassals WHERE lord_player = ?').bind(playerId).first();
  return r ? r.c : 0;
}

export async function addVassal(db, townId, playerId, s, t) {
  await db.prepare(
    `INSERT OR REPLACE INTO vassals (town_id, player_id, lord_player, lord_town, since, until, next_tribute)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).bind(townId, playerId, s.vas.lord, s.vas.ltown, t, s.vas.until || 0, s.vas.until ? Math.min(s.vas.until, t + VASSAL.tributeMs) : t + VASSAL.tributeMs).run();
}

// Banden tussen mij en een andere speler, in één vraag: rel = 'lord' (ik ben zijn heer), 'vassal' (hij is mijn heer) of null;
// lordTeam = de clan van mijn heer als ik vazal ben (die clan val ik niet aan), anders 0.
export async function vassalTies(db, me, other) {
  const rows = (await db.prepare(
    `SELECT v.player_id, v.lord_player, lp.team_id AS lord_team FROM vassals v JOIN players lp ON lp.id = v.lord_player
     WHERE v.player_id = ? OR (v.player_id = ? AND v.lord_player = ?)`,
  ).bind(me, other, me).all()).results;
  let rel = null; let lordTeam = 0;
  for (const r of rows) {
    if (r.player_id === me) { lordTeam = r.lord_team || 0; if (r.lord_player === other) rel = 'vassal'; }
    else if (r.lord_player === me) rel = 'lord';
  }
  return { rel, lordTeam };
}

// zet een vazal vrij (in de stad zelf én in de tabel)
export async function freeVassal(db, world, row, t, why) {
  const del = await db.prepare('DELETE FROM vassals WHERE town_id = ?').bind(row.town_id).run();
  if (!del.meta.changes) return false;
  const { town } = await mutateTown(db, world, row.town_id, t, (s) => {
    s.vas = null;
    delete s.loy;
    delete s.unrest;
    s.loyShield = t + LOYALTY.shieldMs;
  });
  const lord = await db.prepare('SELECT name FROM players WHERE id = ?').bind(row.lord_player).first();
  const lname = lord ? lord.name : '?';
  const text = {
    time: [`${town.name} is weer vrij`, `${town.name} is niet langer je vazal`],
    ransom: [`Losgeld betaald: ${town.name} is vrij`, `${town.name} kocht zich vrij`], // (vrijkopen kan niet meer)
    attack: [`${town.name} is bevrijd`, `${town.name} werd bevrijd`],
    gone: [`${town.name} is weer vrij`, `${town.name} is vrij`],
  }[why] || [`${town.name} is vrij`, `${town.name} is vrij`];
  const data = { type: 'vassal', event: 'free', why, town: town.name, lord: lname, shieldUntil: t + LOYALTY.shieldMs };
  await addReport(db, row.player_id, t, 'vassal', text[0], data);
  await addReport(db, row.lord_player, t, 'vassal', text[1], data);
  return true;
}

// Na een gewonnen aanval op de heer: zijn vazallen uit het team van de aanvaller zijn vrij.
export async function liberateByAttack(db, world, lordPlayer, attackerTeam, t) {
  const rows = (await db.prepare(
    'SELECT v.* FROM vassals v JOIN players p ON p.id = v.player_id WHERE v.lord_player = ? AND p.team_id = ?',
  ).bind(lordPlayer, attackerTeam).all()).results;
  const freed = [];
  for (const r of rows) if (await freeVassal(db, world, r, t, 'attack')) freed.push(r.town_id);
  return freed;
}

// Schatting en einde van de vazallen die aan de beurt zijn (licht: hooguit 2 per verzoek, via de index).
export async function processVassals(db, world, now, max = 2) {
  const due = (await db.prepare('SELECT * FROM vassals WHERE next_tribute <= ? ORDER BY next_tribute LIMIT ?').bind(now, max).all()).results;
  for (const v of due) {
    try {
      if (v.until && v.until <= now) { await freeVassal(db, world, v, v.until, 'time'); continue; } // na 3 dagen vanzelf vrij
      await sendTribute(db, world, v, now);
    } catch (e) {
      console.error('vassal', v.town_id, e && e.stack);
    }
  }
}

async function sendTribute(db, world, v, now) {
  const lock = await db.prepare('UPDATE vassals SET next_tribute = ? WHERE town_id = ? AND next_tribute = ?')
    .bind(v.until ? Math.min(v.until, now + VASSAL.tributeMs) : now + VASSAL.tributeMs, v.town_id, v.next_tribute).run();
  if (!lock.meta.changes) return;
  const lordTown = await db.prepare('SELECT t.id, t.x, t.y, p.team_id FROM towns t JOIN players p ON p.id = t.player_id WHERE t.id = ?').bind(v.lord_town).first();
  if (!lordTown) { await db.prepare('DELETE FROM vassals WHERE town_id = ?').bind(v.town_id).run(); return; }
  const hours = VASSAL.tributeMs / 3600000;
  const { town, result: res } = await mutateTown(db, world, v.town_id, now, (s) => {
    const r = rates(s, world.speed);
    const out = {};
    for (const k of RES) {
      const amt = Math.floor(Math.min(s.res[k], r[k] * hours * VASSAL.tribute));
      if (amt > 0) { out[k] = amt; s.res[k] -= amt; }
    }
    return out;
  });
  if (!Object.keys(res).length) return;
  const owner = await db.prepare('SELECT team_id FROM players WHERE id = ?').bind(v.player_id).first();
  const dur = travelMs(world, town, lordTown, MARKET.merchantSpeed);
  await db.prepare(
    `INSERT INTO marches (player_id, team_id, kind, from_town, from_x, from_y, target_kind, target_id, target_team, to_x, to_y,
       units, res, depart_at, arrive_at, status) VALUES (?, ?, 'tribute', ?, ?, ?, 'town', ?, ?, ?, ?, '{}', ?, ?, ?, 'out')`,
  ).bind(v.player_id, owner ? owner.team_id : 0, v.town_id, town.x, town.y, lordTown.id, lordTown.team_id, lordTown.x, lordTown.y,
    JSON.stringify(res), now, now + dur).run();
}

// punten die een heer krijgt van zijn vazallen: { lordPlayerId: punten }
export function vassalShare(rows, scoreOf) {
  const out = {};
  for (const v of rows) out[v.lord_player] = (out[v.lord_player] || 0) + Math.round((scoreOf(v.player_id) || 0) * VASSAL.scoreShare);
  return out;
}

export { loyalty };

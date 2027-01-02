// Elite-upgrades (2/1/2027, UPGRADES in rules.js): elk volk kiest er één van vier, definitief, en ze werkt enkel in een live slag en enkel
// voor wie zelf bestuurt (UP in fieldbattle.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { UNITS, CIVS, CIV_IDS, UPGRADES, UPGRADE_IDS, ELITE_UP, UNIQUE_UNITS, TECH_IDS, HILL_TECH, upgradesOf, eliteOf, costValue } from '../public/shared/rules.js';
import { newTownState, checkResearch, doResearch, advance, townScore, settleWar, GameError } from '../public/shared/sim.js';
import { createBattle, stepTo, battleOutcome, replayBattle, duelBattle, liveUpgrade, eliteUsed, queueOrder, giveOrder, _t, FB } from '../public/shared/fieldbattle.js';
import { resolveBattle, fateOf } from '../public/shared/battle.js';
import { stateSum } from '../public/js/battleview.js';

const ALL = Object.fromEntries(TECH_IDS.map((t) => [t, 1]));
const field = (att, def, o = {}) => createBattle({ kind: 'field', att, defGroups: [{ key: 'h', units: def }], campSeed: 50003, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: false, now: 0, ...o });
// twee figuren tegenover elkaar, zonder aanloop
const pair = (k, foe, id, o = {}) => {
  const st = field({ [k]: o.n || 1 }, { [foe]: o.m || 1 }, { techA: { elite: o.def ? null : id }, techD: { elite: o.def ? id : null }, ...o.b });
  const a = st.units.find((u) => u.s === 0); const d = st.units.find((u) => u.s === 1);
  const rd = st.regs.find((r) => r.id === d.sq); rd.fx = -1; rd.fy = 0; const ra = st.regs.find((r) => r.id === a.sq); ra.fx = 1; ra.fy = 0;
  a.x = 0; a.y = 0; d.x = 0.8; d.y = 0; a.mv = 0; d.mv = 0;
  return { st, a, d, ra, rd };
};
const dmg = (k, foe, id, o) => { const p = pair(k, foe, id, o); if (o && o.run) p.a.mv = 1; return _t.damage(p.st, o && o.back ? p.d : p.a, o && o.back ? p.a : p.d); };

test('elk volk heeft vier upgrades: per elite-eenheid een aanvallende en een verdedigende, met een eigen naam en tekst', () => {
  assert.equal(UPGRADE_IDS.length, 4 * CIV_IDS.length);
  for (const c of CIV_IDS) {
    const l = upgradesOf(c);
    assert.equal(l.length, 4, c);
    for (const k of CIVS[c].units) for (const kind of ['att', 'def']) assert.equal(l.filter((id) => UPGRADES[id].unit === k && UPGRADES[id].kind === kind).length, 1, `${k} ${kind}`);
  }
  assert.equal(new Set(UPGRADE_IDS.map((id) => UPGRADES[id].name)).size, UPGRADE_IDS.length, 'elke naam één keer');
  for (const id of UPGRADE_IDS) { const U = UPGRADES[id]; assert.equal(id, `${U.unit}_${U.kind}`); assert.ok(U.desc.length > 40 && U.gain && Object.keys(U.fx).length, id); }
  assert.equal(HILL_TECH.elite, undefined, 'de heuvelstad zelf heeft er geen');
  assert.ok(costValue(ELITE_UP.cost) >= 60000, 'kostelijk');
});

function kroon(civ = 'turks') {
  const s = newTownState(0, civ);
  s.buildings.find((b) => b.type === 'tc').level = 5;
  s.buildings.push({ id: 900, type: 'academy', x: 0, y: 0, level: 3 }, { id: 901, type: 'smithy', x: 0, y: 4, level: 5 });
  for (let i = 0; i < 2; i++) s.buildings.push({ id: 902 + i, type: 'storage', x: 4 + i, y: 0, level: 5 });
  s.nextId = 950; s.res = { food: 50000, wood: 50000, stone: 50000, gold: 50000 };
  return s;
}

test('kiezen: Kroontijd, Academie 3 en Smidse 5, enkel van je eigen volk, één keer', () => {
  const need = (f) => { const s = kroon(); f(s); return checkResearch(s, 'janissary_att'); };
  assert.equal(need(() => {}), null);
  assert.match(need((s) => { s.buildings.find((b) => b.type === 'tc').level = 4; }), /Kroon/);
  assert.match(need((s) => { s.buildings.find((b) => b.type === 'academy').level = 2; }), /Academie niveau 3/);
  assert.match(need((s) => { s.buildings.find((b) => b.type === 'smithy').level = 4; }), /Smidse niveau 5/);
  assert.match(need((s) => { s.res.gold = 1000; }), /Niet genoeg/);
  assert.match(checkResearch(kroon(), 'hoplite_att'), /ander volk/);
  assert.ok(checkResearch(kroon(), 'constructor') && checkResearch(kroon(), 'janissary_xyz'), 'onzin wordt geweigerd');
  const s = kroon(); const before = { ...s.res }; const pts = townScore(s);
  doResearch(s, 'bombard_def', 0, 1);
  for (const r of Object.keys(ELITE_UP.cost)) assert.equal(before[r] - s.res[r], ELITE_UP.cost[r]);
  assert.equal(s.research.end, ELITE_UP.time * 1000);
  assert.match(checkResearch(s, 'janissary_att'), /loopt al/);
  assert.equal(eliteOf(s.tech), null, 'nog bezig');
  advance(s, ELITE_UP.time * 1000 + 1000, 1);
  assert.equal(eliteOf(s.tech), 'bombard_def'); assert.equal(s.research, null);
  assert.ok(townScore(s) >= pts + costValue(ELITE_UP.cost) / 50 - 1, 'telt mee voor de punten, zoals een onderzoek');
  assert.match(checkResearch(s, 'janissary_att'), /Schanskorven/); assert.match(checkResearch(s, 'bombard_def'), /al/);
  assert.throws(() => doResearch(s, 'janissary_att', 0, 1), GameError);
  // klaar terwijl het leger onderweg is: telt mee (settleWar)
  const w = kroon(); doResearch(w, 'janissary_def', 0, 1); settleWar(w, ELITE_UP.time * 1000); assert.equal(eliteOf(w.tech), 'janissary_def');
  assert.equal(eliteOf({ elite: 'toString' }), null); assert.equal(eliteOf(null), null);
});

test('ze werkt enkel voor wie zelf bestuurt: niet als de computer leidt, niet automatisch en niet in een replay', () => {
  const id = 'samurai_def';
  const st = field({ samurai: 3 }, { sword: 3 }, { techA: { ...ALL, elite: id }, aiDef: true });
  assert.equal(liveUpgrade(st, 0), id); assert.deepEqual(eliteUsed(st), [id, null]);
  const ai = field({ samurai: 3 }, { sword: 3 }, { techA: { ...ALL, elite: id }, aiAtt: true, aiDef: true });
  assert.equal(liveUpgrade(ai, 0), null); assert.equal(eliteUsed(ai), undefined);
  // het bevel overnemen zet haar aan, het bevel geven aan de computer zet haar uit
  giveOrder(ai, 0, null, { take: true }); assert.equal(liveUpgrade(ai, 0), id);
  giveOrder(ai, 0, null, { ai: true }); assert.equal(liveUpgrade(ai, 0), null);
  assert.equal(liveUpgrade(field({ sword: 3 }, { sword: 3 }, { techA: { elite: id } }), 0), id); // gekozen, maar
  assert.equal(eliteUsed(field({ sword: 3 }, { sword: 3 }, { techA: { elite: id } })), undefined); // niemand op het veld voor wie ze telt
  // automatisch: exact dezelfde uitslag met en zonder
  for (const u of UPGRADE_IDS) {
    const o = { attUnits: { [UPGRADES[u].unit]: 30, sword: 20 }, groups: [{ key: 'h', units: { [UPGRADES[u].unit]: 20, spear: 30 } }], wall: 3, towerDef: 300 };
    assert.deepEqual(resolveBattle({ ...o, attTech: { ...ALL, elite: u }, defTech: { ...ALL, elite: u } }), resolveBattle({ ...o, attTech: ALL, defTech: ALL }), u);
  }
  // replay: niets; zelf overspelen: wel, voor jouw kant
  const g = [{ key: 'h', units: { sword: 20 } }]; const rb = resolveBattle({ attUnits: { samurai: 20 }, groups: g });
  const rec = { kind: 'field', role: 'att', att: { samurai: 20 }, defGroups: g, campSeed: 5, dir: { x: -1, y: 0 }, side: { att: {}, def: {} }, techA: { elite: id }, techD: null, view: { seed: 5, camp: true, field: true }, fate: fateOf(rb, g) };
  assert.equal(liveUpgrade(replayBattle(rec), 0), null);
  const du = duelBattle(rec); assert.equal(liveUpgrade(du, du.ai[0] ? 1 : 0), du.ai[0] ? null : id);
});

test('een slag onder leiding van de computer verloopt letterlijk hetzelfde met of zonder upgrade', () => {
  for (const id of ['chariot_att', 'chukonu_def', 'immortal_att', 'huskarl_def', 'camel_def', 'bombard_att']) {
    const k = UPGRADES[id].unit; const run = (elite) => {
      const st = field({ [k]: 10, sword: 8 }, { rider: 6, archer: 10 }, { techA: { ...ALL, elite }, techD: ALL, aiAtt: true, aiDef: true });
      stepTo(st, 40000); const c = JSON.parse(JSON.stringify(st)); delete c.el; return c;
    };
    assert.deepEqual(run(id), run(null), id);
  }
});

test('wat elke upgrade doet: schade die ze doen en krijgen', () => {
  const more = (k, foe, id, x, o) => assert.ok(Math.abs(dmg(k, foe, id, o) / dmg(k, foe, null, o) - x) < 0.02, `${id}: ${(dmg(k, foe, id, o) / dmg(k, foe, null, o)).toFixed(2)} in plaats van ${x}`);
  const got = (k, foe, id, x, o = {}) => more(foe, k, id, x, { def: true, ...o }); // foe (kant 0) slaat k (kant 1, met de upgrade)
  more('camel', 'sword', 'camel_att', 1.5); more('camel', 'rider', 'camel_att', 1);
  more('hoplite', 'sword', 'hoplite_att', 1.33); more('peltast', 'rider', 'peltast_def', 1.4);
  more('lionguard', 'sword', 'lionguard_att', 1.35); more('stonethrower', 'sword', 'stonethrower_att', 3);
  got('chariot', 'sword', 'chariot_def', 0.68 * 0.85); got('chariot', 'rider', 'chariot_def', 0.85);
  got('hoplite', 'sword', 'hoplite_def', 0.77); got('hoplite', 'archer', 'hoplite_def', 1);
  got('peltast', 'knight', 'peltast_def', 0.72); got('samurai', 'sword', 'samurai_def', 0.79); got('yabusame', 'archer', 'yabusame_def', 0.75);
  got('elephant', 'archer', 'elephant_def', 0.5); got('firelancer', 'sword', 'firelancer_def', 0.65); got('bombard', 'archer', 'bombard_def', 0.65);
  got('janissary', 'rider', 'janissary_def', 0.72 * 0.95); got('lionguard', 'sword', 'lionguard_def', 1 / (1 + (1.75 / 1.3 - 1) * 0.6));
  more('sword', 'lionguard', 'lionguard_def', 1.75 / 1.3, { def: true, back: true }); // ze slaan ook harder als verdediger
  assert.ok(dmg('janissary', 'knight', 'janissary_att') > dmg('janissary', 'knight', null) * 1.1, 'lange loop: door meer pantser');
  assert.ok(dmg('huskarl', 'knight', 'huskarl_att') > dmg('huskarl', 'knight', null) * 1.3, 'Deense bijl');
  // een stormloop: eerste snede ruim 4 keer, en op een gesloten falanx of wagenburg is hij een gewone klap
  assert.ok(Math.abs(dmg('samurai', 'sword', 'samurai_att', { run: true }) / dmg('samurai', 'sword', null, { run: true }) - (1.3 + 4.5) / 1.3) < 0.01);
  for (const [k, id] of [['hoplite', 'hoplite_def'], ['janissary', 'janissary_def']]) assert.ok(Math.abs(dmg('rider', k, id, { def: true, run: true }) / dmg('rider', k, id, { def: true }) - 1) < 1e-9, id);
  // bloedroes: hoe meer wonden, hoe harder
  const p = pair('berserker', 'sword', 'berserker_att'); const full = _t.damage(p.st, p.a, p.d); p.a.hp = p.a.hp0 / 2;
  assert.ok(Math.abs(_t.damage(p.st, p.a, p.d) / full - (1 + UPGRADES.berserker_att.fx.blood / 2)) < 0.01);
  // in de rug van een gesloten falanx slaan geeft niets extra
  const b = pair('sword', 'hoplite', 'hoplite_def', { def: true }); const front = _t.damage(b.st, b.a, b.d); b.rd.fx = 1; assert.equal(_t.damage(b.st, b.a, b.d), front);
});

test('bereik: verre worp, lange loop, hagelschot en lange arm', () => {
  const reach = (k, id, e) => { const st = field({ [k]: 1 }, { sword: 1 }, { techA: { elite: id } }); return _t.reach(st, st.units[0], e || null); };
  assert.equal(reach('peltast', 'peltast_att'), reach('peltast', null) + 1); assert.equal(reach('janissary', 'janissary_att'), reach('janissary', null) + 1);
  assert.equal(reach('stonethrower', 'stonethrower_att'), 8); assert.equal(reach('stonethrower', 'stonethrower_def', { wall: 1 }), 10);
  assert.ok(reach('stonethrower', null, { wall: 1 }) < 7);
});

test('treffers: zeiswielen, vuurzee (herladen), dubbel magazijn, gifpijlen, fluitende pijlen', () => {
  const line = (k, id, n = 4, foe = 'sword') => { const p = pair(k, foe, id, { m: n }); const l = p.st.units.filter((u) => u.s === 1); l.forEach((u, i) => { u.x = 0.8 + i * 0.3; u.y = i * 0.25; }); return { ...p, l, lost: () => l.map((u) => u.hp0 - u.hp) }; };
  const z = line('chariot', 'chariot_att'); _t.hit(z.st, z.a, z.l[0]); assert.ok(z.lost()[1] > 0 && Math.abs(z.lost()[1] / z.lost()[0] - 0.15) < 0.02, 'wie ernaast staat krijgt 15%');
  const z0 = line('chariot', null); _t.hit(z0.st, z0.a, z0.l[0]); assert.equal(z0.lost()[1], 0);
  const v = line('firelancer', 'firelancer_att'); v.a.mv = 1; _t.hit(v.st, v.a, v.l[0]); const one = v.lost()[1]; assert.ok(one > 0, 'de stormloop brandt door');
  v.a.mv = 1; _t.hit(v.st, v.a, v.l[0]); assert.equal(v.lost()[1], one, 'nog niet herladen'); v.st.n += UPGRADES.firelancer_att.fx.cool; v.a.mv = 1; _t.hit(v.st, v.a, v.l[0]); assert.ok(v.lost()[1] > one, 'herladen');
  const c = line('chukonu', 'chukonu_att', 4, 'knight'); _t.hit(c.st, c.a, c.l[0]); assert.equal(c.lost().filter((x) => x > 0).length, 3, 'het doelwit en twee buren');
  const g = line('chukonu', 'chukonu_def', 1, 'knight'); const before = _t.damage(g.st, g.l[0], g.a); _t.hit(g.st, g.a, g.l[0]); assert.ok(g.l[0].sl > g.st.n);
  assert.ok(Math.abs(_t.damage(g.st, g.l[0], g.a) / before - 0.55) < 0.01, 'vergiftigd: bijna de helft minder schade'); g.st.n = g.l[0].sl; assert.ok(Math.abs(_t.damage(g.st, g.l[0], g.a) / before - 1) < 0.01, 'na 3 seconden voorbij');
  const f = line('yabusame', 'yabusame_att', 1); f.rd.mo = 100; _t.hit(f.st, f.a, f.l[0]); assert.ok(f.rd.mo < 100, 'een treffer kost moed');
});

test('in de slag: ossenspan, boog op de rug, berenvel, tienduizend, paardenschrik en schildburcht', () => {
  const go = (st, ms) => { st.ready = [true, true]; stepTo(st, 200 + ms); return st; };
  // het eerste schot van de bombarde valt na 3 seconden in plaats van 6
  const cd = (id) => go(field({ bombard: 1 }, { sword: 1 }, { techA: { elite: id } }), 0).units[0].cd; assert.ok(cd('bombard_att') < 4200 && cd(null) > 5900, `${cd('bombard_att')} ${cd(null)}`);
  // onsterfelijken schieten op wie nadert, met een stand die de browser kent (stateSum)
  const shoot = (id) => { const st = field({ immortal: 4 }, { sword: 4 }, { techA: { elite: id } }); st.units.forEach((u, i) => { u.x = u.hx = u.s ? 3 : 0; u.y = u.hy = (i % 4) * 0.7; }); st.regs.forEach((r) => { r.x = r.s ? 3 : 0; r.y = 1; }); return go(st, 2500); };
  const sh = shoot('immortal_att'); assert.ok(sh.units.some((u) => u.s === 1 && u.hp < u.hp0)); assert.ok(sh.units.some((u) => u.vt > 0)); assert.ok(shoot(null).units.every((u) => u.vt === undefined));
  const x = stateSum(sh); sh.units[0].vt += 100; assert.notEqual(stateSum(sh), x);
  // genezen en overleven
  const heal = (id) => { const st = field({ berserker: 1 }, { spear: 1 }, { techA: { elite: id } }); st.units[0].hp = 20; st.units[1].x = st.units[1].hx = 12; return go(st, 5000).units[0].hp - 20; };
  assert.ok(Math.abs(heal('berserker_def') / heal(null) - 3) < 0.1);
  const left = (id) => { const st = field({ immortal: 20 }, { sword: 1 }, { techA: { elite: id } }); for (const u of st.units.filter((q) => q.s === 0).slice(0, 10)) u.hp = 0; return battleOutcome(st).attLeft.immortal; };
  assert.ok(left('immortal_def') === 15 && left(null) === 13);
  // kamelen: ruiters vlakbij zijn bang, voetvolk niet, en het stopt als de computer het bevel krijgt
  const c = field({ camel: 2 }, { rider: 2, sword: 2 }, { techA: { elite: 'camel_def' } }); c.units.forEach((u, i) => { u.x = u.hx = i * 0.6; u.y = u.hy = 0; }); go(c, 100);
  const reg = (k) => c.regs.find((r) => r.k === k); assert.ok(reg('rider').fear && reg('rider').fc); assert.ok(!reg('sword').fear);
  giveOrder(c, 0, null, { ai: true }); stepTo(c, c.t + 100); assert.ok(!reg('rider').fc && !reg('rider').fear);
  const h = field({ huskarl: 2, archer: 2 }, { archer: 2 }, { techA: { elite: 'huskarl_def' } }); h.units.forEach((u, i) => { u.x = u.hx = u.s ? 14 : i * 0.5; u.y = u.hy = 0; }); go(h, 100);
  assert.ok(h.regs.filter((r) => r.s === 0).every((r) => r.sb === 0.65), 'ook de boogschutters ernaast'); assert.ok(!h.regs.find((r) => r.s === 1).sb);
});

test('muurbreker: olifanten beuken een poort open, zes tellen als één stormram', () => {
  const mk = (id) => { const s = newTownState(0, 'persia'); s.terr = { seed: 7, cl: [], lots: [] }; s.buildings.push({ id: 900, type: 'wall', x: 0, y: 0, level: 3 }); s.walls = []; for (let i = 7; i < 17; i++) s.walls.push(i + 7 * 100);
    const st = createBattle({ kind: 'town', att: { elephant: 1, ram: 1 }, defGroups: [{ key: 'h', units: { spear: 1 } }], town: s, townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: true, now: 0, techA: { elite: id } }); return st; };
  const w = { wall: 1, hp: 500, i: 0, j: 0 }; const per = (st, k) => { const u = st.units.find((x) => x.k === k); return _t.damage(st, u, w) / UNITS[k].rate; };
  const a = mk('elephant_att'); const b = mk(null);
  assert.ok(Math.abs((per(a, 'elephant') - per(b, 'elephant')) / per(a, 'ram') - 1 / 6) < 1e-6);
});

test('balans: elke upgrade maakt haar eenheid merkbaar sterker, maar nooit onverslaanbaar (live, gelijke waarde, computer tegen computer)', () => {
  _t.upgradesForAll(true);
  try {
    const WORK = { food: 1, wood: 1, stone: 16 / 11, gold: 16 / 11 };
    const val = (k) => Math.sqrt(Object.entries(UNITS[k].cost).reduce((a, [r, n]) => a + WORK[r] * n, 0) * UNITS[k].pop * 90);
    const V = 2400; const foes = ['sword', 'knight', 'archer', 'hoplite', 'camel', 'chukonu'];
    const left = (A, D, ua, ud) => { const st = field({ [A]: Math.round(V / val(A)) }, { [D]: Math.round(V / val(D)) }, { techA: { ...ALL, elite: ua }, techD: { ...ALL, elite: ud }, aiAtt: true, aiDef: true }); stepTo(st, 420000); const o = battleOutcome(st); return (o.attWins ? (o.attLeft[A] || 0) * val(A) : -((o.defLeft.h || {})[D] || 0) * val(D)) / V; }; // (wie verliest en vlucht, telt niet meer mee)
    for (const k of UNIQUE_UNITS.filter((u) => !UNITS[u].siege)) for (const kind of ['att', 'def']) {
      const id = `${k}_${kind}`; if (id === 'elephant_att') continue; // enkel tegen muren
      let d = 0; let n = 0;
      for (const f of foes) { if (f === k) continue; d += left(k, f, id, null) - left(k, f, null, null) - left(f, k, null, id) + left(f, k, null, null); n += 2; }
      assert.ok(d / n > 0.015 && d / n < 0.7, `${id}: ${(d / n).toFixed(3)}`);
    }
  } finally { _t.upgradesForAll(false); }
});

test('een bevel in de wachtrij zet de upgrade op dezelfde tik aan, ook na bewaren en laden', () => {
  const mk = () => field({ samurai: 4 }, { sword: 4 }, { techA: { ...ALL, elite: 'samurai_def' }, aiAtt: true, aiDef: true });
  const a = mk(); queueOrder(a, 0, null, { take: true }, 30); let b = JSON.parse(JSON.stringify(a));
  stepTo(a, 6000); for (let t = 500; t <= 6000; t += 500) { stepTo(b, t); b = JSON.parse(JSON.stringify(b)); }
  assert.equal(stateSum(a), stateSum(b)); assert.equal(liveUpgrade(a, 0), 'samurai_def'); assert.equal(a.v, FB.v);
});

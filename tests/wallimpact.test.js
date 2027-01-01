// Muren met impact (gevraagd 15/12: "zonder rammen of katapulten geraak je moeilijk door muren; met zwaarden heel traag;
// ook in de automatische slag; de muur van de verliezer verliest levens, dan niveaus, of zelfs muurstukken").
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { handle } from '../functions/lib/routes.js';
import {
  newTownState, advance, effectiveWall, wallCond, wallLevelNow, damageWall, wreckWalls, breachTiles, wallRepairCost, checkRepairWall, doRepairWall,
  bLevel, wallEnclosed, wallUpCost, wallCount, wallWholeIn,
} from '../public/shared/sim.js';
import { tileIndex, tileOf } from '../public/shared/territory.js';
import { createBattle, stepTo, battleOutcome, FB } from '../public/shared/fieldbattle.js';
import { COMBAT, WALL_HP, WALL_TILE, levelCost, levelTime } from '../public/shared/rules.js';
import { wallPlan } from '../functions/lib/botbrain.js';

// een stad met een ring van muren rond (-2..13) en een poort van 2 tegels in het midden van elke kant
function town({ walls = 3, towers = 0 } = {}) {
  const s = newTownState(0, 'greece');
  s.buildings[0].level = 3;
  s.buildings.find((b) => b.type === 'wall').level = walls;
  let id = 10;
  const list = [['house', 1, 1, 2], ['barracks', 3, 8, 2]];
  if (towers >= 1) list.push(['tower', 0, 10, 2]);
  if (towers >= 2) list.push(['tower', 11, 0, 2]);
  for (const [type, x, y, level] of list) s.buildings.push({ id: id++, type, x, y, level });
  const gate = (i, j) => ((i === 6 || i === 7) && (j === -2 || j === 13)) || ((j === 6 || j === 7) && (i === -2 || i === 13));
  s.walls = []; s.gates = [];
  if (walls) {
    for (let i = -2; i <= 13; i++) for (const j of [-2, 13]) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
    for (let j = -1; j <= 12; j++) for (const i of [-2, 13]) (gate(i, j) ? s.gates : s.walls).push(tileIndex(i, j));
  }
  return s;
}
const siege = (att, def, s = town(), dir = { x: -1, y: 0.1 }) => createBattle({
  kind: 'town', att, defGroups: [{ key: 'home', units: def }], town: s, townId: 7, dir, aiAtt: true, aiDef: true, now: 0,
});
const lostHp = (st) => st.walls.map((w) => w.hp0 - Math.max(0, w.hp));

test('live: zonder belegeringstuig hakt het voetvolk heel traag (hooguit wallCrowd levens per seconde per muurstuk), een ram veel sneller', () => {
  // zwaardvechters zonder ram: per muurstuk nooit meer dan FB.wallCrowd levens per seconde, wat er ook tegen staat
  const st = siege({ sword: 60 }, { archer: 2 });
  stepTo(st, 120000);
  const secs = (st.n - st.ph1) * FB.tick / 1000;
  const sw = lostHp(st);
  assert.ok(Math.max(...sw) > 0, 'ze hakken wel');
  assert.ok(sw.every((d) => d <= FB.wallCrowd * (secs + 1)), `hooguit ${FB.wallCrowd}/s per muurstuk: ${Math.max(...sw)} in ${secs} s`);
  assert.ok(!st.walls.some((w) => w.hp <= 0), 'na 2 minuten nog geen bres in een stenen muur');
  // één ram slaat in dezelfde tijd wel een bres (een poort)
  const rm = siege({ ram: 1, sword: 4 }, { archer: 2 });
  stepTo(rm, 120000);
  assert.ok(rm.walls.some((w) => w.hp <= 0), 'de ram sloeg een bres');
  // per slag: voetvolk een klein deel van zijn schade, ruiters de helft daarvan
  assert.ok(FB.wallMelee.inf <= 0.06 && FB.wallMelee.cav < FB.wallMelee.inf && FB.wallMelee.rng < FB.wallMelee.inf);
});

test('live: niemand glipt door een muur zonder bres (afronden vóór de tegel gekozen wordt)', () => {
  const keep = FB.wallMelee;
  FB.wallMelee = { inf: 0, cav: 0, rng: 0 }; // muren die niet stuk kunnen
  try {
    for (const [att, dir] of [[{ sword: 40 }, { x: -1, y: 0.1 }], [{ knight: 30, sword: 20 }, { x: 0.3, y: -1 }]]) {
      const st = siege(att, { archer: 4 }, town(), dir);
      let inside = 0;
      for (let t = 0; t < 4 * 60000 && st.over == null; t += 500) {
        stepTo(st, t);
        for (const u of st.units) {
          if (u.s !== 0 || u.hp <= 0) continue;
          const i = Math.floor(u.x); const j = Math.floor(u.y);
          if (i >= -2 && i <= 13 && j >= -2 && j <= 13) inside++;
        }
      }
      assert.equal(inside, 0, `${JSON.stringify(att)}: niemand op of achter de muur`);
      assert.notEqual(st.over, 0, 'en dus ook niet gewonnen');
    }
  } finally { FB.wallMelee = keep; }
});

test('live: muren maken het zonder rammen echt moeilijker; met een ram is er snel een bres', () => {
  const def = { spear: 10, archer: 10 };
  const open = siege({ sword: 24 }, def, town({ walls: 0 }));
  stepTo(open, 12 * 60000);
  assert.equal(open.over, 0, 'zonder muur wint 24 tegen 20');
  // (over 12 richtingen: één slag hangt van het toeval af. Gemeten over 144 richtingen: de aanvaller wint er 21 tot 24%)
  let won = 0;
  for (let k = 0; k < 12; k++) { const walled = siege({ sword: 24 }, def, town({ walls: 5 }), { x: Math.cos(k * 0.5236 + 0.1), y: Math.sin(k * 0.5236 + 0.1) }); stepTo(walled, 12 * 60000); if (walled.over === 0) won++; }
  assert.ok(won <= 5, `achter muur 5 houden 20 verdedigers 24 zwaardvechters meestal tegen (${won} van de 12 keer verloren)`);
  const rams = siege({ sword: 24, ram: 2 }, def, town({ walls: 5 }));
  let breach = null;
  for (let t = 0; t < 12 * 60000 && rams.over == null; t += 1000) {
    stepTo(rams, t);
    if (breach == null && rams.walls.some((w) => w.hp <= 0)) breach = (rams.n - rams.ph1) * FB.tick;
  }
  assert.ok(breach != null && breach < 90000, `2 rammen slaan binnen anderhalve minuut een bres (${breach} ms)`);
  assert.equal(rams.over, 0, 'en dan wint de aanvaller');
  // wat er viel, staat in de uitslag (tegelnummers in de stad), plus hoeveel muur er in totaal sneuvelde
  const o = battleOutcome(rams);
  assert.ok(o.walled && o.wallsDown.length >= 1 && o.wallWorth >= o.wallsDown.length);
  for (const idx of o.wallsDown) assert.ok(rams.walls.some((w) => w.hp <= 0 && tileIndex(w.i, w.j) === idx));
});

test('staat van de muur: levens, een niveau verliezen, vanzelf herstellen of sneller voor grondstoffen; een beschadigde muur is zwakker', () => {
  const s = town({ walls: 3 });
  assert.equal(wallCond(s), 100); assert.equal(wallLevelNow(s), 3); assert.equal(effectiveWall(s), 3);
  assert.ok(wallEnclosed(s));
  // 40% levens weg: telt als 2,6
  assert.deepEqual(damageWall(s, 40), { hit: 40, levels: 0 });
  assert.equal(wallCond(s), 60); assert.equal(effectiveWall(s), 2.6);
  // nog 80%: een niveau minder, het nieuwe niveau op 80%
  assert.deepEqual(damageWall(s, 80), { hit: 80, levels: 1 });
  assert.equal(bLevel(s, 'wall'), 2); assert.equal(wallCond(s), 80); assert.equal(effectiveWall(s), 1.8);
  // hooguit COMBAT.maxWallDamage niveaus per slag; een lopende verbetering bouwt naar het niveau erboven
  s.builds.push({ bid: 2, to: 3, start: 0, end: 1e9 });
  assert.equal(damageWall(s, 500).levels, 2);
  assert.equal(bLevel(s, 'wall'), 0); assert.equal(s.wallHp, undefined); assert.equal(effectiveWall(s), 0);
  assert.equal(s.builds[0].to, 1);
  // vanzelf herstellen: WALL_HP.regen % per speluur (x de snelheid van de wereld)
  const r = town({ walls: 4 });
  damageWall(r, 50);
  r.t = 0; advance(r, 3600000 * 5, 1);
  assert.ok(Math.abs(wallCond(r) - (50 + 5 * WALL_HP.regen)) < 0.01, String(wallCond(r)));
  advance(r, 3600000 * 5.5, 10); // een half uur op een wereld met snelheid 10 = 5 speluren
  assert.ok(Math.abs(wallCond(r) - (50 + 10 * WALL_HP.regen)) < 0.01, 'sneller op een snellere wereld');
  advance(r, 3600000 * 200, 1);
  assert.equal(r.wallHp, undefined, 'helemaal hersteld');
  // sneller herstellen: (100 - staat)% van WALL_HP.cost x de prijs van het niveau
  const m = town({ walls: 4 });
  assert.equal(wallRepairCost(m), null); assert.match(checkRepairWall(m), /niet beschadigd/);
  damageWall(m, 50);
  const cost = wallRepairCost(m); const base = wallUpCost(m, 4, false);
  assert.equal(base.stone, levelCost('wall', 4).stone + WALL_TILE.cost[4].stone * wallCount(m));
  assert.equal(cost.stone, Math.ceil(base.stone * WALL_HP.cost * 0.5));
  m.res = { food: 0, wood: 0, stone: 0, gold: 0 };
  assert.match(checkRepairWall(m), /grondstoffen/);
  m.res = { food: 0, wood: 50000, stone: 50000, gold: 0 };
  doRepairWall(m);
  assert.equal(wallCond(m), 50, 'niet in één tel'); assert.equal(m.res.stone, 50000 - cost.stone);
  assert.equal(wallRepairCost(m), null); assert.match(checkRepairWall(m), /al hersteld/);
  // half zo lang als niveau 4 bouwen, en geleidelijk
  const half4 = levelTime('wall', 4) / 2;
  assert.equal(wallWholeIn(m), half4);
  advance(m, m.t + half4 / 2, 1);
  assert.ok(Math.abs(wallCond(m) - 75) < 0.01, `halverwege: ${wallCond(m)}`); assert.ok(Math.abs(effectiveWall(m) - 3.75) < 0.01);
  advance(m, m.t + half4 / 2, 1);
  assert.equal(wallCond(m), 100); assert.equal(m.wallFix, undefined); assert.equal(m.wallHp, undefined);
  // een verbeterde muur is weer helemaal heel
  const u = town({ walls: 3 });
  damageWall(u, 60);
  u.builds.push({ bid: 2, to: 4, start: 0, end: 1000 });
  advance(u, 2000, 1);
  assert.equal(bLevel(u, 'wall'), 4); assert.equal(wallCond(u), 100);
  // live slag: een beschadigde muur heeft minder levens per muurstuk
  const full = siege({ sword: 4 }, { archer: 1 }, town({ walls: 3 }));
  const hurt = town({ walls: 3 }); damageWall(hurt, 50);
  const half = siege({ sword: 4 }, { archer: 1 }, hurt);
  const hp = (st) => st.walls.find((w) => !w.g).hp0;
  assert.equal(hp(half), Math.round(hp(full) * (1 - WALL_HP.live * 0.5)));
});

test('bressen: aan de kant van de aanvaller, aaneengesloten, enkel muurstukken; wat kapot ging verdwijnt (een poort in zijn geheel)', () => {
  const s = town({ walls: 3 });
  const n0 = s.walls.length;
  // de aanvaller komt van het westen: de bressen liggen in de westmuur (i = -2), naast elkaar, niet in de poort
  const b = breachTiles(s, { x: -1, y: 0.05 }, 3);
  assert.equal(b.length, 3);
  const pts = b.map(tileOf);
  assert.ok(pts.every((p) => p.i === -2), JSON.stringify(pts));
  const js = pts.map((p) => p.j).sort((a, c) => a - c);
  assert.ok(js[2] - js[0] <= 2, 'aaneengesloten');
  assert.ok(b.every((x) => s.walls.includes(x) && !s.gates.includes(x)));
  assert.deepEqual(breachTiles(s, { x: 0, y: 1 }, 1).map(tileOf).map((p) => p.j), [13], 'van het zuiden: de zuidmuur');
  assert.deepEqual(breachTiles(s, { x: 1, y: 0 }, 0), []);
  // in puin: weg uit de muur, de stad is niet meer dicht
  assert.equal(wreckWalls(s, b), 3);
  assert.equal(s.walls.length, n0 - 3); assert.ok(!wallEnclosed(s));
  assert.ok(effectiveWall(s) < 3 * 0.5, 'een muur met een gat telt maar 30%');
  // één tegel van een poort kapot: de hele poort (2 tegels) verdwijnt
  const g0 = s.gates.length;
  assert.equal(wreckWalls(s, [s.gates[0]]), 2);
  assert.equal(s.gates.length, g0 - 2);
});

// ---------- via de server: een aanval op een ommuurde stad ----------
const dir = new URL('../migrations/', import.meta.url);
async function memoryD1() {
  const { DatabaseSync } = await import('node:sqlite');
  const raw = new DatabaseSync(':memory:');
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.sql')).sort()) raw.exec(readFileSync(new URL(f, dir), 'utf8'));
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => raw.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: raw.prepare(sql).all(...args) }),
    run: async () => {
      const r = raw.prepare(sql).run(...args);
      return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
    },
  });
  return { raw, prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const st of list) out.push(await st.run()); return out; } };
}
async function world() {
  const db = await memoryD1();
  const env = { DB: db, ADMIN_KEY: 'k' };
  const call = async (method, path, body, cookie) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    if (cookie) headers.cookie = cookie;
    const res = await handle({ request: new Request(`http://x/api${path}`, { method, headers, body: body && JSON.stringify(body) }), env });
    return { status: res.status, data: await res.json() };
  };
  const reg = async (n) => {
    const headers = { 'content-type': 'application/json', 'x-admin-key': 'k' };
    const res = await handle({ request: new Request('http://x/api/register', { method: 'POST', headers, body: JSON.stringify({ name: n, password: 'geheim123', civ: 'greek' }) }), env });
    return (res.headers.get('set-cookie') || '').split(';')[0];
  };
  assert.equal((await call('POST', '/admin/reset', { peaceHours: 24, teamSize: 2, seed: 11, bots: 0 })).status, 200);
  const P = {};
  for (const n of ['Anna', 'Bert', 'Cas', 'Dirk']) P[n] = await reg(n);
  const now = Date.now();
  const sql = (q, ...v) => db.raw.prepare(q).run(...v);
  const one = (q, ...v) => db.raw.prepare(q).get(...v);
  sql('UPDATE world SET start_at = ?', now - 3 * 86400000);
  sql('UPDATE players SET created_at = ?', now - 2 * 86400000);
  const townOf = (n) => one('SELECT t.id, t.state FROM towns t JOIN players p ON p.id = t.player_id WHERE p.name = ?', n);
  const edit = (n, fn) => { const t = townOf(n); const s = JSON.parse(t.state); fn(s); sql('UPDATE towns SET state = ? WHERE id = ?', JSON.stringify(s), t.id); };
  const state = (n) => JSON.parse(townOf(n).state);
  // Dirk: stadsmuur 3, een gesloten ring met 4 poorten (zoals de computer bouwt), 2 speervechters thuis
  edit('Dirk', (s) => {
    s.buildings.find((b) => b.type === 'wall').level = 3;
    const plan = wallPlan();
    s.walls = plan.walls.map(([i, j]) => tileIndex(i, j)); s.gates = plan.gates.map(([i, j]) => tileIndex(i, j));
    s.units = { spear: 2 };
  });
  const attack = async (units) => {
    edit('Anna', (s) => { s.units = { ...units }; });
    const r = await call('POST', '/march', { kind: 'attack', targetKind: 'town', targetId: townOf('Dirk').id, units }, P.Anna);
    assert.equal(r.status, 200, JSON.stringify(r.data));
    sql('UPDATE players SET last_seen = 0'); // niemand online: automatisch
    sql("UPDATE marches SET arrive_at = ? WHERE kind = 'attack' AND status = 'out'", Date.now() - 120000);
    await call('GET', '/state', null, P.Bert);
    const rep = one("SELECT data FROM reports WHERE kind = 'defense' ORDER BY id DESC LIMIT 1");
    sql("UPDATE marches SET status = 'done' WHERE kind = 'attack'");
    return JSON.parse(rep.data);
  };
  return { call, P, sql, one, state, edit, attack };
}

test('server: de muur van de verliezer verliest levens (en bressen met rammen); een afgeslagen aanval kost niets; herstellen kan', async () => {
  const w = await world();
  const s0 = w.state('Dirk');
  assert.ok(wallEnclosed(s0), 'Dirk is helemaal ommuurd');
  const tiles0 = s0.walls.length + s0.gates.length;
  // ridders zonder rammen winnen (2 verdedigers), maar de muur verliest enkel de levens van de bestorming: geen bres
  let rep = await w.attack({ knight: 60 });
  assert.equal(rep.attWins, true);
  assert.ok(rep.wallPen < 1, 'zonder rammen telde de aanval minder');
  assert.equal(rep.wallLost, 0);
  const hit1 = rep.wallHit;
  assert.ok(hit1 >= COMBAT.wallWear && hit1 < 40, `levens: ${hit1}%`);
  let s = w.state('Dirk');
  assert.equal(bLevel(s, 'wall'), 3);
  assert.ok(Math.abs(wallCond(s) - (100 - hit1)) < 1, `staat ${wallCond(s)}`);
  assert.equal(s.walls.length + s.gates.length, tiles0);
  // met 6 rammen: bijna een heel niveau aan levens en 2 bressen aan de kant van Anna; de muur verliest een niveau
  w.edit('Dirk', (x) => { x.units = { spear: 2 }; });
  rep = await w.attack({ knight: 60, ram: 6 });
  assert.equal(rep.attWins, true);
  assert.ok(rep.wallHit >= 90, `levens: ${rep.wallHit}%`);
  assert.equal(rep.wallDamage, 1, 'een niveau minder');
  assert.equal(rep.wallLost, 2, 'twee muurstukken in puin');
  s = w.state('Dirk');
  assert.equal(bLevel(s, 'wall'), 2);
  assert.equal(s.walls.length + s.gates.length, tiles0 - 2);
  assert.ok(!wallEnclosed(s), 'er zit een gat in de muur');
  // de bres dichten: in de rij van de metselaars, niet meteen
  assert.equal(s.rub.w.length, 2);
  w.edit('Dirk', (x) => { x.buildings.find((b) => b.type === 'tc').level = 2; x.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 }; }); // (ring 1 is pas bouwgrond in het Brons)
  const br = await w.call('POST', '/wall/breach', {}, w.P.Dirk);
  assert.equal(br.status, 200, JSON.stringify(br.data)); assert.equal(br.data.state.wq.l.length, 2); assert.ok(!wallEnclosed(br.data.state));
  assert.equal((await w.call('POST', '/wall/breach', {}, w.P.Dirk)).status, 400, 'geen tweede keer');
  assert.match((await w.call('POST', '/walls/move', { tiles: [[-1, 0]], dx: 1, dy: 0 }, w.P.Dirk)).data.error, /metselaars|beschadigd/);
  // een afgeslagen aanval: de muur van de winnaar verliest niets
  w.edit('Dirk', (x) => { x.units = { spear: 60, archer: 40 }; x.walls = s0.walls; x.gates = s0.gates; delete x.wq; delete x.rub; });
  const before = w.state('Dirk');
  rep = await w.attack({ knight: 10 });
  assert.equal(rep.attWins, false);
  assert.equal(rep.wallHit, 0); assert.equal(rep.wallLost, 0);
  s = w.state('Dirk');
  assert.equal(bLevel(s, 'wall'), 2); assert.ok(wallCond(s) >= wallCond(before));
  // herstellen voor grondstoffen: betaald, en dan duurt het nog even
  w.edit('Dirk', (x) => { x.res = { food: 5000, wood: 5000, stone: 5000, gold: 5000 }; });
  const r = await w.call('POST', '/wall/repair', {}, w.P.Dirk);
  if (wallCond(s) < 100) {
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.ok(wallCond(r.data.state) < 100 && r.data.state.wallFix > 0);
  } else assert.equal(r.status, 400);
  assert.equal((await w.call('POST', '/wall/repair', {}, w.P.Dirk)).status, 400, 'niet twee keer betalen');
});

// Belegering (live slag): schutters op de muur schieten even ver als op de grond maar minder hard, er is maar plaats voor
// FB.wallCap soldaten per muurtegel, wie stilstaat onder vuur (zelf besturen) blijft niet staan, het schilddak houdt pijlen
// tegen en elk stuk belegeringstuig is een eigen regiment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, stepTo, giveOrder, membersMap, aliveN, nav, cellOf, onWall, FB, FORMS, formsFor, _t as FBT } from '../public/shared/fieldbattle.js';
import { newTownState } from '../public/shared/sim.js';
import { tileIndex } from '../public/shared/territory.js';

// een stad met een ring van muren (een poort van 2 tegels per kant), de aanvaller komt van het westen
function walled() {
  const s = newTownState(0, 'greece');
  s.buildings[0].level = 3;
  s.buildings.find((b) => b.type === 'wall').level = 3;
  s.walls = []; s.gates = [];
  for (let i = -2; i <= 13; i++) for (const j of [-2, 13]) (i === 6 || i === 7 ? s.gates : s.walls).push(tileIndex(i, j));
  for (let j = -1; j <= 12; j++) for (const i of [-2, 13]) (j === 6 || j === 7 ? s.gates : s.walls).push(tileIndex(i, j));
  return s;
}
const siege = (att, def, o = {}) => createBattle({
  kind: 'town', att, defGroups: [{ key: 'home', units: def }], town: walled(), townId: 7, dir: { x: -1, y: 0 }, aiAtt: false, aiDef: true, now: 0, ...o,
});
const start = (st) => { giveOrder(st, 0, null, { ready: true }); giveOrder(st, 1, null, { ready: true }); stepTo(st, st.t + 200); };
const center = (list) => ({ x: list.reduce((a, u) => a + u.x, 0) / list.length, y: list.reduce((a, u) => a + u.y, 0) / list.length });

test('belegering: een schutter op de muur schiet even ver als op de grond, met 0,7 x de schade', () => {
  const st = siege({ sword: 1 }, { archer: 1 });
  const nv = nav(st);
  const a = st.units.find((u) => u.s === 1 && u.k === 'archer');
  const e = st.units.find((u) => u.s === 0);
  e.x = -5.5; e.y = 4.5;
  a.x = -1.5; a.y = 4.5; // op de muur (westkant)
  assert.ok(onWall(st, nv, a), 'staat op de muur');
  const up = FBT.damage(st, a, e); const rUp = FBT.reach(st, a, e);
  a.x = -0.5; a.y = 4.5; // vlak erachter, op de grond
  assert.ok(!onWall(st, nv, a));
  const down = FBT.damage(st, a, e); const rDown = FBT.reach(st, a, e);
  assert.equal(rUp, rDown, 'zelfde bereik');
  assert.equal(rUp, FB.ranged);
  assert.ok(Math.abs(up / down - FB.wallShot) < 1e-9, `schade op de muur x${FB.wallShot}: ${up} / ${down}`);
});

test('belegering: hooguit FB.wallCap soldaten per muurtegel; wie niet past, staat als eigen regiment achter de muur', () => {
  // klein leger (1 soldaat per figuur): hooguit 2 figuren per tegel
  let st = siege({ sword: 10 }, { archer: 40 });
  let nv = nav(st);
  const perTile = new Map();
  for (const u of st.units) if (u.s === 1 && onWall(st, nv, u)) perTile.set(cellOf(st, u.x, u.y), (perTile.get(cellOf(st, u.x, u.y)) || 0) + aliveN(u));
  assert.ok(perTile.size > 0 && Math.max(...perTile.values()) <= 2);
  // groot leger (7 soldaten per figuur): een figuur neemt ook de tegels ernaast in; de rest staat achter de muur
  st = siege({ sword: 10 }, { archer: 400 });
  nv = nav(st);
  const wallTiles = st.walls.filter((w) => !w.g).length;
  const on = st.units.filter((u) => u.s === 1 && u.k === 'archer' && onWall(st, nv, u));
  const off = st.units.filter((u) => u.s === 1 && u.k === 'archer' && !onWall(st, nv, u));
  const nOn = on.reduce((a, u) => a + aliveN(u), 0);
  assert.ok(on.length && off.length, 'een deel op de muur, de rest erachter');
  assert.ok(nOn <= FB.wallCap * wallTiles && nOn < 200, `${nOn} schutters op de muur`);
  assert.equal(new Set(on.map((u) => cellOf(st, u.x, u.y))).size, on.length, 'twee figuren van 7 passen niet samen op één tegel');
  assert.equal(nOn + off.reduce((a, u) => a + aliveN(u), 0), 400, 'niemand verdwijnt');
  const rOn = new Set(on.map((u) => u.sq)); const rOff = new Set(off.map((u) => u.sq));
  for (const id of rOff) assert.ok(!rOn.has(id), 'wie achter de muur staat, is een apart regiment');
  for (const id of rOn) assert.equal(st.regs[id - 1].spread, 1);
});

test('belegering: de verdediger zet zelf schutters op de muur waar al anderen staan: enkel zoveel als er plaats is', () => {
  const st = siege({ sword: 10 }, { archer: 60 }, { aiDef: false });
  start(st);
  const nv = nav(st);
  // alle schutters op hetzelfde muurstuk
  const w = st.walls.find((x) => !x.g && x.i === -2 && x.j === 3);
  giveOrder(st, 1, st.units.filter((u) => u.s === 1).map((u) => u.id), { x: w.i + 0.5, y: w.j + 0.5 });
  const load = new Map();
  for (const u of st.units) if (u.s === 1) { const c = cellOf(st, u.hx, u.hy); if (nv.p1[c] === 3) load.set(c, (load.get(c) || 0) + 1); }
  assert.ok(Math.max(...load.values()) <= 2, 'niet meer dan 2 figuren (van 1 soldaat) per tegel');
});

test('zelf besturen: voetvolk dat stilstaat onder vuur, slaat na ±5 s een bres in de dichtste muur', () => {
  const st = siege({ sword: 24 }, { archer: 30 });
  start(st);
  const M = membersMap(st);
  const r = st.regs.find((x) => x.s === 0 && x.k === 'sword');
  giveOrder(st, 0, M.get(r.id).map((u) => u.id), { x: -5, y: 4.5 }); // 3 tegels voor de muur, binnen bereik van de schutters
  let shotAt = null;
  for (let k = 0; k < 400 && r.st !== 'wall'; k++) {
    stepTo(st, st.t + 100);
    if (shotAt == null && r.uq) shotAt = st.n;
  }
  assert.equal(r.st, 'wall', 'ze rammen de muur');
  assert.ok(shotAt != null && (st.n - shotAt) * FB.tick >= FB.fireMs - 200, 'pas na ±5 s onder vuur');
  assert.equal(r.chg, 1, 'na de bres stormen ze door');
});

test('zelf besturen: ruiters onder vuur die niemand raken, wijken buiten bereik; de computer doet dat niet zo', () => {
  const st = siege({ knight: 12 }, { archer: 30 });
  start(st);
  const r = st.regs.find((x) => x.s === 0 && x.k === 'knight');
  giveOrder(st, 0, membersMap(st).get(r.id).map((u) => u.id), { x: -5, y: 4.5 });
  let moved = false;
  for (let k = 0; k < 400; k++) {
    stepTo(st, st.t + 100);
    if (r.st === 'move' && r.gx != null && r.gx < -6) moved = true;
    if (moved && r.st === 'hold') break;
  }
  assert.ok(moved && r.st === 'hold', 'ze trokken zich terug');
  const c = center(membersMap(st).get(r.id));
  const shooters = st.units.filter((u) => u.s === 1 && u.hp > 0 && u.k === 'archer');
  const near = Math.min(...shooters.map((u) => Math.sqrt((u.x - c.x) ** 2 + (u.y - c.y) ** 2)));
  assert.ok(near > FB.ranged, `buiten bereik: ${near.toFixed(2)}`);
});

test('schilddak: een kwart van de schade van pijlen, enkel voor wie te voet gaat met een schild', () => {
  const st = siege({ sword: 2 }, { archer: 1 });
  const a = st.units.find((u) => u.s === 1);
  const e = st.units.find((u) => u.s === 0);
  const re = st.regs[e.sq - 1];
  a.x = 0.5; a.y = 4.5; e.x = -1; e.y = 4.5; // allebei binnen, op de grond
  re.f = 'line'; const line = FBT.damage(st, a, e);
  re.f = 'roof'; const roof = FBT.damage(st, a, e);
  assert.ok(Math.abs(roof / line - FORMS.roof.fx.missile) < 1e-9, `${roof} / ${line}`);
  assert.ok(FORMS.roof.fx.speed < 1, 'traag');
  for (const k of ['spear', 'sword', 'hoplite', 'lionguard', 'immortal', 'peltast']) assert.ok(formsFor(k).includes('roof'), k);
  for (const k of ['archer', 'samurai', 'knight', 'yabusame', 'villager', 'ram']) assert.ok(!formsFor(k).includes('roof'), k);
});

test('belegeringstuig: elke ram en katapult is een eigen figuur en regiment, ook in een groot leger', () => {
  const st = siege({ sword: 400, ram: 5, catapult: 3 }, { archer: 20 });
  const siegeUnits = st.units.filter((u) => u.s === 0 && (u.k === 'ram' || u.k === 'catapult'));
  assert.equal(siegeUnits.length, 8);
  assert.ok(siegeUnits.every((u) => u.n === 1));
  assert.equal(new Set(siegeUnits.map((u) => u.sq)).size, 8, 'elk een eigen regiment');
  assert.ok(st.units.filter((u) => u.s === 0).length <= FB.maxPerSide + 8);
  // heel veel belegeringstuig: dan toch samen (hooguit FB.siegeSolo figuren)
  const big = siege({ sword: 50, ram: 40 }, { archer: 20 });
  assert.ok(big.units.filter((u) => u.k === 'ram').length <= FB.siegeSolo);
  assert.equal(big.units.filter((u) => u.k === 'ram').reduce((a, u) => a + u.n, 0), 40);
});

// Gezien op 18/12: een leger dat de speler achter de muur stuurde (of op een poort), stond minutenlang op de muur te hakken,
// ook de schutters (pijlen op steen), terwijl de schutters op de muur hen neerschoten: 328 verloren, 34 gedood.
const defHp = (st) => st.units.filter((u) => u.s === 1 && u.k !== 'tower').reduce((a, u) => a + Math.max(0, u.hp), 0);
test('zelf besturen: schutters die achter de muur gestuurd worden, slaan geen bres maar schieten op de muur', () => {
  const st = siege({ archer: 24, sword: 12 }, { archer: 30 });
  start(st);
  const ids = st.units.filter((u) => u.s === 0).map((u) => u.id);
  giveOrder(st, 0, ids, { x: st.plaza.x, y: st.plaza.y }); // onbereikbaar: achter de muur
  const regs = st.regs.filter((r) => r.s === 0);
  const arch = regs.filter((r) => r.k === 'archer');
  for (let k = 0; k < 600 && regs.some((r) => r.st === 'move'); k++) stepTo(st, st.t + 100);
  assert.ok(arch.every((r) => r.st !== 'wall'), `schutters hakken niet op de muur: ${arch.map((r) => r.st)}`);
  assert.ok(regs.some((r) => r.k === 'sword' && r.st === 'wall'), 'het voetvolk slaat wel een bres');
  const hp0 = defHp(st);
  stepTo(st, st.t + 15000);
  assert.ok(defHp(st) < hp0, 'de verdedigers op de muur worden geraakt');
});

test('zelf besturen: schutters die op een poort afgestuurd worden, schieten op de verdedigers binnen bereik', () => {
  const st = siege({ archer: 24 }, { archer: 30 });
  start(st);
  const gi = st.walls.findIndex((w) => w.g && w.i < 0);
  giveOrder(st, 0, st.units.filter((u) => u.s === 0).map((u) => u.id), { wall: gi });
  const hp0 = defHp(st);
  stepTo(st, st.t + 30000);
  assert.ok(defHp(st) < hp0, 'de verdedigers bij de poort worden geraakt');
});

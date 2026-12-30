// Rekentijd van een live slag (30/12, na de mail van Cloudflare 'Workers CPU limit exceeded'): de motor rekent minder na, met exact dezelfde
// uitkomst, en een pas gestarte server neemt de eerste peilingen kleinere happen. Deze tests bewaken dat daar niets van te merken is.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, buildStart, buildStep, giveOrder, queueOrder, stepTo, nav, breachOpens, serverTicks, warmUp, WARMUP, FB, _t } from '../public/shared/fieldbattle.js';
import { newTownState } from '../public/shared/sim.js';
import { tileIndex } from '../public/shared/territory.js';

function town() {
  const s = newTownState(0, 'greek'); s.buildings.find((b) => b.type === 'tc').level = 3;
  const ring = []; for (let i = 7; i <= 17; i++) ring.push(tileIndex(i, 7), tileIndex(i, 17)); for (let j = 8; j <= 16; j++) ring.push(tileIndex(7, j), tileIndex(17, j));
  s.gates = [tileIndex(7, 12), tileIndex(7, 13)]; s.walls = ring.filter((k) => !s.gates.includes(k));
  s.buildings.push({ id: 900, type: 'wall', x: 0, y: 0, level: 2 }, { id: 901, type: 'tower', x: 9, y: 9, level: 1 });
  s.nextId = 950; s.terr = { seed: 7, cl: [], lots: [] };
  return s;
}
const base = { smithyA: 1, smithyD: 1, now: 0, dir: { x: -1, y: 0.1 }, aiAtt: false, aiDef: true };
const att = { sword: 14, archer: 10, knight: 6, ram: 2, priest: 1 }; const def = [{ key: 'home', units: { spear: 12, archer: 12, rider: 5 } }];
const KINDS = { stad: () => createBattle({ ...base, kind: 'town', att, defGroups: def, town: town(), townId: 7 }), kamp: () => createBattle({ ...base, kind: 'camp', att, defGroups: def, campSeed: 50026 }), veld: () => createBattle({ ...base, kind: 'field', att, defGroups: def, campSeed: 11 }) };
const copy = (x) => JSON.parse(JSON.stringify(x));

test('de server (elke peiling opnieuw ingelezen) en de browser (één toestand) zien exact dezelfde slag, in happen van elke maat', () => {
  for (const [kind, make] of Object.entries(KINDS)) {
    let sv = copy(make()); const br = copy(sv); let ticks = 0; let k = 0;
    for (const st of [sv, br]) { giveOrder(st, 0, null, { ready: true }); queueOrder(st, 0, null, { charge: true }, 5); queueOrder(st, 0, st.units.filter((u) => u.k === 'archer' && u.s === 0).slice(0, 4).map((u) => u.id), { x: st.plaza.x - 6, y: st.plaza.y + 4 }, 60); }
    while (sv.over == null && ticks < 900) {
      const n = 1 + (k++ * 7) % 10;
      stepTo(sv, sv.t + n * FB.tick, n); for (let i = 0; i < n; i++) stepTo(br, br.t + FB.tick, 1);
      sv = copy(sv); ticks += n;
      if (k % 5 === 0 || sv.over != null) assert.deepEqual(copy(br), sv, `${kind}, tik ${sv.n}`);
    }
    assert.ok(ticks > 150, `${kind}: ${ticks} tikken`);
  }
});

test('het dichtste bereikbare vakje bij een muur: hetzelfde als heel het raster aflopen', () => {
  let seed = 5; const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
  for (let q = 0; q < 400; q++) {
    const w = 3 + Math.floor(rnd() * 20); const h = 3 + Math.floor(rnd() * 20); const fill = [0.02, 0.3, 0.8][q % 3];
    const lab = Int16Array.from({ length: w * h }, () => (rnd() < fill ? 1 : rnd() < 0.5 ? 0 : -1)); lab[Math.floor(rnd() * w * h)] = 1;
    const goal = Math.floor(rnd() * w * h); let bd = Infinity; let bc = -1;
    for (let c = 0; c < w * h; c++) { if (lab[c] !== 1) continue; const d = ((c % w) - (goal % w)) ** 2 + (Math.floor(c / w) - Math.floor(goal / w)) ** 2; if (d < bd) { bd = d; bc = c; } }
    assert.equal(_t.nearestLab({ w, h }, lab, 1, goal), bc);
  }
});

test('het bewaarde slagveld volgt de muren, het puin en de stad: nooit dat van een andere stand', () => {
  const a = KINDS.stad(); const n0 = nav(copy(a));
  assert.equal(nav(copy(a)).p0, n0.p0, 'dezelfde muren: niets opnieuw berekend'); assert.equal(nav(copy(a)).lab0, n0.lab0);
  const b = copy(a); b.walls[4].hp = 0; b.nv++; const n1 = nav(b);
  const c = (b.walls[4].j - b.box.y0) * b.box.w + b.walls[4].i - b.box.x0;
  assert.notEqual(n1.p0, n0.p0); assert.ok(!n0.p0[c] || n0.p0[c] === 3); assert.equal(n1.p0[c], 1, 'door een bres kan je lopen');
  const d = copy(a); const tw = d.units.find((u) => u.k === 'tower'); tw.hp = 0; d.nv++;
  const t = (Math.floor(tw.y) - d.box.y0) * d.box.w + Math.floor(tw.x) - d.box.x0;
  assert.equal(n0.p0[t], 0); assert.equal(nav(d).p0[t], 1, 'over het puin van een toren ook');
  const x = copy(a); breachOpens(x, nav(x), 0); assert.equal(nav(copy(a)).op, undefined, 'wat bij één stand hoort, blijft daar');
});

test('een pas gestarte server neemt kleine happen, haalt ze rustig in en speelt door als hij ver achter raakt', () => {
  const n = WARMUP.n; const st = { phase: 'battle', over: null, t: 0 }; const at = (left) => left * FB.tick;
  WARMUP.n = 0;
  try {
    const got = []; let lag = 0;
    for (let k = 0; k < 12; k++) { lag += 4; const m = Math.min(lag, serverTicks(st, at(lag))); got.push(m); lag -= m; assert.ok(lag <= 5, `${lag} tikken achter`); }
    assert.deepEqual(got.slice(0, 3), [2, 3, 4]); assert.equal(lag, 0, 'alles ingehaald');
    WARMUP.n = 0; assert.equal(serverTicks(st, at(WARMUP.far + 5)), FB.maxTicksPerCall);
    WARMUP.n = 0; serverTicks({ ...st, phase: 'deploy' }, at(4)); assert.equal(WARMUP.n, 0, 'de opstelling telt niet');
    assert.ok(FB.pollMs / FB.tick < WARMUP.steady, 'per peiling kan hij meer aan dan er bijkomt');
  } finally { WARMUP.n = n; }
});

test('opwarmen tijdens de opstelling raakt de slag zelf niet aan', () => {
  const n = WARMUP.n; WARMUP.n = 0;
  try {
    const st = KINDS.stad(); st.wait = [false, true]; st.dw = 0; const was = JSON.stringify(st);
    for (let k = 0; k < WARMUP.spar + 5; k++) warmUp(st);
    assert.equal(JSON.stringify(st), was); assert.equal(WARMUP.n, WARMUP.spar, 'en het stopt vanzelf');
    WARMUP.n = 0; warmUp({ ...st, phase: 'battle' }); assert.equal(WARMUP.n, 0, 'enkel tijdens de opstelling');
  } finally { WARMUP.n = n; }
});

test('een slagveld in stappen, met ertussen alles als tekst bewaard: precies hetzelfde als in één keer', () => {
  const setups = {
    stad: { ...base, kind: 'town', att, defGroups: def, town: town(), townId: 7, techA: { horseshoes: 1 }, techD: { ironbound: 1 }, edge: [0.06, 0], civA: 'turks', wait: [true, false] },
    openStad: { ...base, kind: 'town', att, defGroups: def, town: { ...town(), walls: [], gates: [] }, townId: 7, home: false },
    kamp: { ...base, kind: 'camp', att, defGroups: def, campSeed: 50026 }, veld: { ...base, kind: 'field', att, defGroups: def, campSeed: 11, even: 1, dir: { x: 0, y: 0 } },
  };
  for (const [name, o] of Object.entries(setups)) {
    const before = JSON.stringify(o); const whole = createBattle(o); assert.equal(JSON.stringify(o), before, 'de opdracht zelf verandert niet');
    let p = copy(buildStart(o)); let done = false; let n = 0;
    while (!done) { done = buildStep(p); p = copy(p); n++; }
    assert.deepEqual(p.st, copy(whole), name); assert.equal(p.n, p.all, 'de voortgang klopt'); assert.equal(n, p.all);
  }
});

// Aanvallen in beeld: elke troep slaat of schiet één keer per slag, op haar plaats. Vroeger schoof de hele figuur bij elke slag ook nog
// eens naar voren en terug, en stak ze in je eigen gebied vlak na de slag een tweede keer in het ijle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMY_UNITS, UNITS } from '../public/shared/rules.js';
import { FB } from '../public/shared/fieldbattle.js';
import { rateOf, aimOf, fightTick, indexOf, wide, maxHp } from '../public/shared/skirmish.js';
import { FieldView } from '../public/js/fieldview.js';
import { attackPhase, hasAttackAnim } from '../public/js/figures.js';
import { Movers } from '../public/js/motion.js';

const { SiegeView } = await import('../public/js/siegeview.js');
const ALL = [...ARMY_UNITS, 'noble', 'priest', 'scout', 'barbarian', 'villager', 'boar'].filter((k, i, a) => UNITS[k] && !UNITS[k].catcher && a.indexOf(k) === i); // (een spionnenvanger vecht nooit)

// een canvas dat niets tekent
const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ctx), set: (o, k, v) => { o[k] = v; return true; } });
// zoveel keer begint de beweging opnieuw of keert ze terug: precies één keer per slag
const turns = (list) => list.filter((p, i) => i && p < list[i - 1] - 1e-9).length;

test('elke troep heeft een eigen aanvalsbeweging, en die loopt van slag tot slag één keer door', () => {
  for (const k of ALL) {
    assert.ok(hasAttackAnim(k), `${k}: eigen aanvalsbeweging`);
    const R = UNITS[k].rate;
    for (const gap of [R, rateOf(k), Math.ceil(R / FB.tick) * FB.tick]) {
      const seq = []; for (let t = 0; t < gap; t += 10) seq.push(attackPhase(k, t, R, gap));
      assert.equal(seq[0], 0, `${k}: begint op de slag`);
      assert.equal(turns(seq), 0, `${k}: geen tweede uitval tussen twee slagen (${gap} ms)`);
      assert.ok(seq.at(-1) > 0.98 && seq.at(-1) < 1, `${k}: haalt uit tot vlak voor de volgende slag`);
    }
  }
});

// Eén soldaat (of de vijand) die op zijn plaats staat te vechten tegen iemand die nooit valt: wat tekent het spel, beeld per beeld?
function fightFrames(k, ms) {
  const foe = k === 'boar' || k === 'barbarian'; const hits = []; const shots = [];
  const a = wide({ i: 1, k: foe ? 'spear' : k, hp: 1e6, g: 7, x: 4, y: 7 }); const b = wide({ i: 2, n: 1, k: foe ? k : 'barbarian', hp: 1e6, x: 4.7, y: 7, hx: 4.7, hy: 7 });
  const f = { id: 1, foe: { type: 'camp', id: 0 }, a: [a], b: [b], on: 1, cb: 0, hit: 0, ma: 1 }; const g = { id: 7, order: { type: 'camp' } }; const me = foe ? b : a;
  const E = { todo: [], dt: 100, index: indexOf(f), open: () => true, free: () => true, path: () => ({ p: [], ok: true }), group: () => g, die() {}, ev: (e) => { if (e.e === 'hit' && e.by === me.i) hits.push(e.t); if (e.e === 'shot' && e.u === me) shots.push(e.t); } };
  const drawn = []; const v = new FieldView({ movers: new Movers(), squads: new Map(), state: { terr: { fights: [f] }, civ: 'greek' }, boarSpot: () => null, particles: { sparks() {}, text() {}, dust() {}, step() {} } });
  v.figure = (c, q, x, y, t, o) => { if (q.u === me) drawn.push({ t, x, y, a: o.attack }); };
  let tick = 1000; for (let now = 1000; now < 1000 + ms; now += 16) {
    while (tick + 100 <= now) { tick += 100; fightTick(f, tick, E); }
    v.update(now); for (const q of v.fights[0].units) { q.u.hp = maxHp(q.k); v.draw(ctx, q, now, now); q.u.hp = 1e6; }
  }
  return { drawn, hits, shots };
}

test('in je eigen gebied: wie vecht, blijft op zijn plaats en slaat één keer per slag', () => {
  for (const k of ALL.filter((q) => !UNITS[q].wallsOnly)) {
    const { drawn, hits, shots } = fightFrames(k, 2000 + rateOf(k) * 4); const at = UNITS[k].ranged ? shots : hits; const l = drawn.filter((d) => d.t > at[0] + 200);
    assert.equal(new Set(l.map((d) => `${d.x.toFixed(3)}|${d.y.toFixed(3)}`)).size, 1, `${k}: springt niet naar voren`);
    assert.ok(l.every((d) => d.a != null), `${k}: altijd in de aanslag of aan het slaan`);
    assert.ok(Math.abs(turns(l.map((d) => d.a)) - at.filter((t) => t > at[0]).length) <= 1, `${k}: één beweging per slag (${turns(l.map((d) => d.a))} voor ${at.length} slagen)`);
    assert.ok(at.slice(1).every((t, i) => Math.abs(t - at[i] - rateOf(k)) <= 200), `${k}: om de ${rateOf(k)} ms`);
  }
});

test('een schutter laat los op het moment dat zijn pijl vertrekt, en houdt daarvoor even aan', () => {
  const { drawn, shots } = fightFrames('archer', 9000); const s = shots[1]; const near = (t) => drawn.reduce((a, d) => (Math.abs(d.t - t) < Math.abs(a.t - t) ? d : a)).a;
  assert.ok(near(s - 24) > 0.98, `net ervoor: de pees gespannen (${near(s - 24)})`); assert.ok(near(s + 24) < 0.05, 'en dan is hij weg'); assert.ok(near(s - aimOf('archer') - 60) >= 0.85, 'na het herladen staat hij klaar');
});

test('in een live slag: ook daar verschuift niemand bij een slag', () => {
  for (const k of ALL.filter((q) => q !== 'boar')) {
    const drawn = [];
    const u = { id: 1, s: 0, k, x: 4, y: 7, hp: 5, hp0: 5, n: 1, at: 1000, tg: 2 }; const foe = { id: 2, s: 1, k: 'spear', x: 5, y: 7, hp: 5 };
    const v = Object.assign(Object.create(SiegeView.prototype), {
      movers: new Movers(), colors: ['#00f', '#f00'], figure: (c, q, x, y, t, o) => drawn.push({ x, y, a: o.attack }),
      bv: { state: { units: [u, foe], walls: [], regs: null }, unit: (id) => (id === 2 ? foe : u), isSel: () => false, targets: new Set(), side: 0 },
    });
    for (let bt = 1000; bt < 1000 + UNITS[k].rate; bt += 16) v.drawUnit(ctx, u, u, { x: 50, y: 60 }, 0, bt, bt);
    assert.equal(new Set(drawn.map((d) => `${d.x}|${d.y}`)).size, 1, `${k}: springt niet naar voren`);
    assert.equal(turns(drawn.map((d) => d.a)), 0, `${k}: één beweging per slag`);
  }
});

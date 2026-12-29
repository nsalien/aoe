// Aanvallen in beeld: elke troep slaat of schiet één keer per slag, op haar plaats. Vroeger schoof de hele figuur bij elke slag ook nog
// eens naar voren en terug, en stak ze in je eigen gebied vlak na de slag een tweede keer in het ijle.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ARMY_UNITS, UNITS, FIELD } from '../public/shared/rules.js';
import { FB } from '../public/shared/fieldbattle.js';
import { lastSwing, rateOf } from '../public/shared/skirmish.js';
import { attackPhase, hasAttackAnim } from '../public/js/figures.js';
import { Movers } from '../public/js/motion.js';

const { TownView } = await import('../public/js/town.js');
const { SiegeView } = await import('../public/js/siegeview.js');
const ALL = [...ARMY_UNITS, 'noble', 'priest', 'scout', 'barbarian', 'villager', 'boar'].filter((k, i, a) => UNITS[k] && a.indexOf(k) === i);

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

test('in je eigen gebied: wie vecht, blijft op zijn plaats en slaat één keer per slag', () => {
  for (const k of ALL) {
    const drawn = [];
    const v = Object.assign(Object.create(TownView.prototype), { movers: new Movers(), state: { terr: {} }, drawFightFigure: (c, u, x, y, t, o) => drawn.push({ x, y, a: o.attack }) });
    const f = { id: 1, t0: 0 }; const u = { side: 0, i: 0, k, hp: 5, max: 5, died: null, x: 4, y: 7, ux: 1, uy: 0 };
    const from = FIELD.engageMs + 1000; const gap = rateOf(k);
    for (let now = from; now < from + gap * 4; now += 16) v.drawFighter(ctx, u, { f }, now, now);
    assert.equal(new Set(drawn.map((d) => `${d.x}|${d.y}`)).size, 1, `${k}: springt niet naar voren`);
    assert.ok(drawn.every((d) => d.a != null), `${k}: altijd in de aanslag of aan het slaan`);
    const n = turns(drawn.map((d) => d.a)); assert.ok(n >= 3 && n <= 4, `${k}: één beweging per slag (${n} in 4 slagen)`);
  }
});

test('een schutter laat los op het moment dat zijn pijl vertrekt', () => {
  let a = null; const f = { id: 1, t0: 0 }; const u = { side: 0, i: 0, k: 'archer', hp: 5, max: 5, died: null, x: 4, y: 7, ux: 1, uy: 0 };
  const v = Object.assign(Object.create(TownView.prototype), { movers: new Movers(), state: { terr: {} }, drawFightFigure: (c, q, x, y, t, o) => { a = o.attack; } });
  const hit = lastSwing(f, 0, 0, 'archer', 20000);
  v.drawFighter(ctx, u, { f }, 0, hit - 381); assert.ok(a > 0.98, 'net ervoor: de pees gespannen');
  v.drawFighter(ctx, u, { f }, 0, hit - 380); assert.equal(a, 0, 'de pijl vertrekt (drawProjectiles: 380 ms voor hij raak is)');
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

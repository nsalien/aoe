// Een live slag zelf besturen tot en met het eindscherm (gemeld 30/12: 'this.mark is not a function' bij het verplaatsen van troepen, en daarna
// bleef het scherm op 'Voorbij' staan). Tikken op het slagveld mag het verwerken van de peilingen nooit stukmaken, en de uitslag komt er altijd.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { BattleView, stateSum } from '../public/js/battleview.js';
import { FB, createBattle, stepTo, queueOrder } from '../public/shared/fieldbattle.js';

const copy = (o) => JSON.parse(JSON.stringify(o));
const T0 = 1e12;
const camp = () => createBattle({ kind: 'camp', att: { sword: 8, archer: 12, knight: 6 }, defGroups: [{ key: 'camp', units: { spear: 5, archer: 3 } }],
  smithyA: 2, techA: null, level: 1, campSeed: 50129, dir: { x: -0.768, y: -0.64 }, aiAtt: false, aiDef: true, now: T0 });

// het rekenwerk van BattleView, zonder scherm; clock.T = de klok
function viewer(clock, post = () => ({ then: () => ({ catch() {} }) })) {
  const v = Object.assign(Object.create(BattleView.prototype), {
    o: { now: () => clock.T, toast() {}, post }, shown: 0, none: 0,
    view: { setBattle() {}, screenTile: (gx, gy) => ({ gx, gy, low: { gx, gy } }), cam: {} }, renderBars() {}, flashHint() {},
    showResult() { if (!this.resultShown) this.shown++; this.resultShown = true; }, showNoResult() { if (!this.resultShown) this.none++; this.resultShown = true; },
    id: 1, b: null, state: null, srv: null, fixed: null, selU: new Set(), sel: new Set(), targets: new Set(), prev: new Map(), offs: new Map(), pending: [], marks: new Map(), known: new Map(), alpha: 0,
    pollTimer: setInterval(() => {}, 1e6),
  });
  v.pollTimer.unref();
  return v;
}
const answer = (sv, rev, o = {}) => copy({ id: 1, rev, status: 'live', role: 'att', attMode: 'manual', defMode: 'auto', state: sv, result: null, ...o });

test('tik troepen naar een plek, tik een vijand aan, en speel tot het eindscherm', () => {
  const clock = { T: T0 }; const sv = camp(); let rev = 1;
  const v = viewer(clock, (p, o) => { queueOrder(sv, 0, o.ids, { x: o.x, y: o.y, target: o.target, charge: o.charge, ready: o.ready }, o.at, o.cid); return { then: (ok) => { ok({ battle: answer(sv, ++rev) }); return { catch() {} }; } }; });
  v.apply(answer(sv, rev));
  const me = v.myUnits()[0];
  let tap = 0;
  for (let ms = 0; ms < 180000 && !(v.b.status === 'done'); ms += 100) {
    clock.T = T0 + ms;
    v.run(clock.T);
    if (ms === 1000) { v.setSelUnits([me]); v.command(me.x + 1, me.y + 1, null); tap++; assert.ok(v.tapAt.at, 'de tik wordt getoond'); }
    if (ms === 2000) v.order({ ready: true }), v.selectAll(), v.order({ ready: true });
    if (ms === 6000) { v.selectAll(); const foe = v.state.units.find((u) => u.s === 1 && u.hp > 0); assert.equal(v.state.phase, 'battle'); v.command(0, 0, foe); tap++; }
    if (ms === 14000) { v.selectAll(); v.order({ charge: true }); }
    if (ms % 600 === 0) {
      stepTo(sv, clock.T - FB.delay, 10);
      const done = sv.over != null;
      v.apply(answer(sv, ++rev, done ? { status: 'done', result: { attWins: true } } : {}));
      if (!done && ms > 14600) { const k = copy(sv); while (k.n < v.state.n) stepTo(k, k.t + FB.tick, 1); assert.equal(stateSum(k), stateSum(v.state), 'browser en server zien dezelfde slag'); }
    }
  }
  assert.equal(tap, 2); assert.equal(v.b.status, 'done'); assert.equal(v.shown, 1); assert.equal(v.pollTimer, null, 'niet meer peilen');
});

test('voorbij zonder nieuws in de stand (de rest werd automatisch uitgerekend): toch de uitslag', () => {
  const clock = { T: T0 + 700 }; const sv = camp(); const v = viewer(clock);
  v.apply(answer(sv, 1)); v.apply(answer(sv, 2, { status: 'done', result: { attWins: false } }));
  assert.equal(v.shown, 1); assert.equal(v.pollTimer, null);
  // de browser was al veel verder dan de laatste stand van de server
  const w = viewer(clock); w.apply(answer(sv, 1)); clock.T = T0 + 20000; w.state.t += 19000;
  w.apply(answer(sv, 2, { status: 'done', result: { attWins: false } }));
  assert.equal(w.shown, 1);
});

test('de server rekent de uitslag nog uit: blijven vragen tot ze er is', () => {
  const clock = { T: T0 + 700 }; const sv = camp(); const v = viewer(clock);
  v.apply(answer(sv, 1)); v.apply(answer(sv, 2, { status: 'done', result: { pending: true } }));
  assert.equal(v.shown + v.none, 0); assert.ok(v.pollTimer, 'nog peilen');
  v.apply(answer(sv, 3, { status: 'done', result: { attWins: true } }));
  assert.equal(v.shown, 1); assert.equal(v.pollTimer, null);
  // ze komt nooit: na een tijdje naar de rapporten in plaats van een scherm dat blijft hangen
  const w = viewer(clock);
  w.apply(answer(sv, 1)); w.apply(answer(sv, 2, { status: 'done', result: { pending: true } })); w.doneAt -= 60000;
  w.apply(answer(sv, 2, { status: 'done', result: { pending: true } }));
  assert.equal(w.none, 1); assert.equal(w.pollTimer, null);
});

test('een fout bij het verwerken van de laatste stand houdt de uitslag niet tegen', () => {
  const clock = { T: T0 + 700 }; const sv = camp(); const v = viewer(clock);
  v.apply(answer(sv, 1)); v.take = () => { throw new Error('stuk'); };
  assert.throws(() => v.apply(answer(sv, 2, { status: 'done', result: { attWins: true } })), /stuk/);
  assert.equal(v.shown, 1);
});

// Zo ontstond de fout: een functie mark() en een eigenschap this.mark met dezelfde naam in één klasse. De eigenschap wint, de functie is weg.
test('geen enkele klasse in de browser overschrijft haar eigen functies', () => {
  const dir = new URL('../public/js/', import.meta.url); const cls = {};
  for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.js'))) {
    let cur = null;
    for (const l of fs.readFileSync(new URL(f, dir), 'utf8').split('\n')) {
      const c = /^(?:export )?class (\w+)(?: extends ([\w.]+))?/.exec(l);
      if (c) { cur = cls[c[1]] = { up: c[2] && c[2].split('.').pop(), fn: new Set(), set: new Set() }; continue; }
      if (/^\}/.test(l)) cur = null;
      if (!cur) continue;
      const m = /^  (?:async |get )?\*?(\w+)\([^;]*\{/.exec(l);
      if (m && m[1] !== 'constructor') cur.fn.add(m[1]);
      for (const a of l.matchAll(/this\.(\w+)\s*=(?![=>])/g)) cur.set.add(a[1]);
    }
  }
  assert.ok(Object.keys(cls).length > 15 && cls.BattleView.fn.has('mark') && cls.BattleView.set.has('tapAt'));
  const bad = [];
  for (const [name, c] of Object.entries(cls)) for (let p = c; p; p = cls[p.up]) {
    for (const a of c.set) if (p.fn.has(a)) bad.push(`${name}.${a}`);
    if (p !== c) for (const a of p.set) if (c.fn.has(a)) bad.push(`${name}.${a}`);
  }
  assert.deepEqual(bad, []);
});

// Zolang de trouw van een stad onder 100 staat, traint ze haar leger op 70% van de gewone snelheid (LOYALTY.trainSpeed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { LOYALTY } from '../public/shared/rules.js';
import { newTownState, advance, doTrain, doCancelTrain, trainFactor, trainSlowed, loyaltyRegen } from '../public/shared/sim.js';
import { applyNobles } from '../functions/lib/vassal.js';

const H = 3600000;
const att = { playerId: 7, name: 'Anna', townId: 70, town: 'Annastad', court: 1 };
function town() {
  const s = newTownState(0);
  s.res = { food: 90000, wood: 90000, stone: 90000, gold: 90000 };
  const n = Math.max(...s.buildings.map((b) => b.id)) + 1;
  s.buildings.push({ id: n, type: 'barracks', level: 1, x: 2, y: 2 });
  for (let i = 1; i < 60; i++) s.buildings.push({ id: n + i, type: 'house', level: 5, x: 200 + i, y: 200 });
  s.nextNode = Infinity;
  return s;
}

test('trouw onder 100: het leger traint op 70%, dorpelingen niet', () => {
  assert.equal(LOYALTY.trainSpeed, 0.7);
  const a = town(); const b = town();
  b.loy = 99;
  for (const s of [a, b]) { doTrain(s, 'spear', 3, 0, 1); doTrain(s, 'villager', 2, 0, 1); }
  assert.ok(!trainSlowed(a) && trainSlowed(b));
  assert.equal(b.queues.barracks[0].dur, Math.round(a.queues.barracks[0].dur / 0.7));
  assert.equal(b.queues.tc[0].dur, a.queues.tc[0].dur);
  assert.equal(trainFactor(b, 'villager'), 1);
});

test('een edelman vertraagt ook wat al bezig is, en wat al getraind was blijft behouden', () => {
  const s = town();
  doTrain(s, 'spear', 4, 0, 1);
  doTrain(s, 'spear', 2, 0, 1);
  const d = s.queues.barracks[0].dur;
  const t = d * 1.5; // één klaar, de tweede halfweg
  advance(s, t, 1);
  applyNobles(s, t, 1, att, 0);
  const at = t + (d * 0.5) / 0.7; // de andere helft duurt 1/0,7 keer zo lang
  advance(s, at - 5, 1);
  assert.equal(s.units.spear, 1);
  advance(s, at + 5, 1);
  assert.equal(s.units.spear, 2);
  assert.equal(s.queues.barracks[1].dur, Math.round(d / 0.7), 'ook wie nog wacht in de rij');
  // annuleren: de volgende opdracht begint, nog altijd vertraagd
  doCancelTrain(s, 'barracks', s.queues.barracks[0].id, 0, 'spear', null, s.t);
  const from = s.t;
  advance(s, from + d / 0.7 + 5, 1);
  assert.equal(s.units.spear, 3);
});

test('zodra de trouw weer 100 is, gaat het weer op gewone snelheid, hoe vaak de stad ook bijgerekend wordt', () => {
  const run = (steps) => {
    const s = town();
    doTrain(s, 'spear', 400, 0, 1);
    s.loy = 99;
    s.unrest = H;
    const end = 4 * H;
    for (let i = 1; i <= steps; i++) advance(s, (end * i) / steps, 1);
    return s;
  };
  const one = run(1); const many = run(977);
  const d = one.queues.barracks[0].dur;
  const base = town(); doTrain(base, 'spear', 1, 0, 1);
  assert.equal(d, base.queues.barracks[0].dur, 'weer de gewone duur');
  assert.equal(one.queues.barracks[0].dur0, undefined);
  const full = H + H / loyaltyRegen(one); // onrust + 1 punt herstel
  assert.equal(one.units.spear, Math.floor((full * 0.7 + (4 * H - full)) / d));
  assert.equal(many.units.spear, one.units.spear);
  assert.ok(Math.abs(many.queues.barracks[0].start - one.queues.barracks[0].start) <= 5);
});

test('een vazal traint trager tot hij vrij is', () => {
  const s = town();
  s.loy = 20;
  assert.ok(applyNobles(s, 0, 1, att, 0).conquered);
  doTrain(s, 'spear', 400, 0, 1);
  const slow = s.queues.barracks[0].dur;
  advance(s, 10 * H, 1);
  assert.equal(s.queues.barracks[0].dur, slow);
  delete s.loy; delete s.vas; // bevrijd (vassal.js)
  advance(s, 10 * H + 1000, 1);
  assert.equal(s.queues.barracks[0].dur, Math.round(slow * 0.7));
});

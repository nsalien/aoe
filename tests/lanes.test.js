// Wereldkaart: legers op dezelfde weg krijgen elk een eigen strook en kleur, zodat je ziet wie wie aanvalt (gevraagd 22/12/2026).
import test from 'node:test';
import assert from 'node:assert/strict';
import { makePath } from '../public/js/motion.js';
import { cellsOf, overlap, assignLanes, lineColors, lineKey, offsetLine, FOES, MATES, OWN } from '../public/js/routelanes.js';

const line = (key, ...pts) => ({ key, cells: cellsOf(makePath(pts.map(([x, y]) => ({ x, y })))) });

test('stroken: zelfde weg = elk een eigen strook, tegen elkaar in ook, en wat elkaar enkel kruist blijft op de weg', () => {
  const a = line('a', [0.5, 0.5], [10.5, 0.5]); const b = line('b', [0.5, 0.5], [10.5, 0.5], [10.5, 6.5]);
  const c = line('c', [10.5, 0.5], [0.5, 0.5]); const d = line('d', [5.5, -5.5], [5.5, 5.5]);
  assert.deepEqual(overlap(a.cells, b.cells), { same: true, opp: false });
  assert.deepEqual(overlap(a.cells, c.cells), { same: false, opp: true });
  assert.deepEqual(overlap(a.cells, d.cells), { same: false, opp: false });
  const L = assignLanes([a, b, c, d]);
  assert.equal(L.get('a'), 0); assert.equal(L.get('d'), 0, 'een kruispunt is geen gedeelde weg');
  // plaats naast de weg gezien vanuit één richting: a, b en c vallen nooit samen (c loopt andersom)
  const at = [L.get('a'), L.get('b'), -L.get('c')];
  assert.equal(new Set(at.map((v) => v || 0)).size, 3, `${at}`);
});

test('stroken: tien aanvallen op één weg krijgen tien plaatsen, dicht bij de weg', () => {
  const L = assignLanes(Array.from({ length: 10 }, (_, i) => line(`n${i}`, [0.5, 0.5], [8.5, 0.5])));
  const s = [...L.values()].sort((x, y) => x - y);
  assert.deepEqual(s, [-4, -3, -2, -1, 0, 1, 2, 3, 4, 5]);
});

test('stroken: wie al onderweg is, houdt zijn strook als er een leger bij komt of wegvalt', () => {
  const mk = (k) => line(k, [0.5, 0.5], [8.5, 0.5]);
  const L1 = assignLanes([mk('a'), mk('b'), mk('c')]);
  const L2 = assignLanes([mk('z'), mk('c'), mk('b')], L1); // a is er niet meer, z is nieuw
  assert.equal(L2.get('b'), L1.get('b')); assert.equal(L2.get('c'), L1.get('c'));
  assert.equal(L2.get('z'), 0, 'de vrijgekomen plaats op de weg');
});

test('kleuren: vijanden warm, clanleden koel, jij goud; elke speler een andere en altijd dezelfde', () => {
  const order = { foe: ['Bert', 'Dirk'], mate: ['Cees'] };
  const want = [{ player: 'Dirk', side: 'foe' }, { player: 'Bert', side: 'foe' }, { player: 'Anna', side: 'own' }, { player: 'Cees', side: 'mate' }, { player: 'Bert', side: 'foe' }];
  const C = lineColors(want, order);
  assert.equal(C.size, 4); assert.equal(C.get('own|Anna'), OWN);
  assert.equal(C.get('foe|Bert'), FOES[0]); assert.equal(C.get('foe|Dirk'), FOES[1]); assert.ok(MATES.includes(C.get('mate|Cees')));
  assert.deepEqual(lineColors([want[1]], order).get('foe|Bert'), FOES[0], 'dezelfde kleur als hij alleen onderweg is');
  // meer spelers dan kleuren: wie nu onderweg is, krijgt toch een andere
  const many = Array.from({ length: 12 }, (_, i) => `S${i}`);
  const D = lineColors([{ player: 'S1', side: 'foe' }, { player: 'S7', side: 'foe' }], { foe: many });
  assert.notEqual(D.get('foe|S1'), D.get('foe|S7'));
});

test('lijnen: golven van dezelfde speler naar hetzelfde doel zijn één lijn; terugkeren en een ander doel niet', () => {
  const m = (o = {}) => ({ player: 'Anna', kind: 'attack', status: 'out', from: { x: 1, y: 2 }, to: { x: 9, y: 9, kind: 'town', id: 3 }, ...o });
  assert.equal(lineKey(m()), lineKey(m({ id: 8 })));
  assert.notEqual(lineKey(m()), lineKey(m({ status: 'back' })));
  assert.notEqual(lineKey(m()), lineKey(m({ player: 'Bert' })));
  assert.notEqual(lineKey(m()), lineKey(m({ to: { x: 9, y: 8, kind: 'town', id: 4 } })));
  // rechts van de looprichting (y naar beneden): naar rechts lopen = eronder
  const o = offsetLine([[0, 0], [10, 0], [20, 0], [30, 0]], 7);
  assert.ok(o.every(([, y]) => Math.abs(y - 7) < 1e-9));
});

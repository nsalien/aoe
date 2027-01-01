// De opstelplaats van de aanvaller (1/1, gemeld met een foto: 'bij veel troepen zijn de troepen te dicht bijeen'): groot genoeg, en de
// regimenten staan naast en achter elkaar in plaats van door elkaar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, inZone, nav, giveOrder, FB } from '../public/shared/fieldbattle.js';
import { newTownState, ensureTerritory } from '../public/shared/sim.js';

const army = { sword: 16, spear: 17, knight: 19, rider: 2, chukonu: 37, archer: 22, ram: 2, priest: 2 }; // zoals op de foto, met wat tuig
const town = (seed) => { const s = newTownState(0, 'greek'); s.buildings[0].level = 4; ensureTerritory(s, seed); return s; };
const field = (kind, q) => {
  const a = (q / 12) * Math.PI * 2 + 0.1; const seed = kind === 'town' ? 300 + q : 50000 + q * 7;
  return createBattle({ kind, att: army, defGroups: [{ key: 'd', units: { spear: 40, archer: 30 } }], town: kind === 'town' ? town(seed) : undefined, townId: seed, campSeed: seed, dir: { x: Math.cos(a), y: Math.sin(a) }, now: 0 });
};
// hoeveel figuren staan er vlak bij iemand van een ander regiment?
const mixed = (st) => {
  const U = st.units.filter((u) => u.s === 0);
  return U.filter((u) => U.some((v) => v.sq !== u.sq && Math.hypot(v.x - u.x, v.y - u.y) < 0.7)).length / U.length;
};

for (const [kind, min, avg] of [['camp', 120, 200], ['field', 250, 300], ['town', 110, 200]]) {
  test(`opstelplaats (${kind}): ruim genoeg, en de regimenten staan niet door elkaar`, () => {
    let sum = 0; let mix = 0;
    for (let q = 0; q < 12; q++) {
      const st = field(kind, q); const nv = nav(st); let n = 0;
      for (let c = 0; c < nv.N; c++) if (inZone(st, nv, 0, c)) n++;
      assert.ok(n >= min, `${kind} richting ${q}: ${n} tegels`);
      sum += n; mix += mixed(st);
      for (const u of st.units.filter((x) => x.s === 0)) assert.ok(inZone(st, nv, 0, (Math.floor(u.y) - st.box.y0) * st.box.w + Math.floor(u.x) - st.box.x0), 'iedereen staat in de opstelplaats');
    }
    assert.ok(sum / 12 >= avg, `gemiddeld ${Math.round(sum / 12)} tegels`);
    assert.ok(mix / 12 < 0.05, `${Math.round((mix / 12) * 100)}% staat door elkaar`);
  });
}

test('het hele leger verplaatsen tijdens de opstelling: ook dan genoeg ruimte ertussen', () => {
  const st = field('camp', 0); const U = st.units.filter((u) => u.s === 0);
  const c = { x: U.reduce((a, u) => a + u.x, 0) / U.length, y: U.reduce((a, u) => a + u.y, 0) / U.length };
  giveOrder(st, 0, U.map((u) => u.id), { x: c.x + st.dir.x, y: c.y + st.dir.y });
  assert.ok(mixed(st) < 0.12, `${Math.round(mixed(st) * 100)}% staat door elkaar`);
  assert.ok(FB.campMargin >= 10);
});
